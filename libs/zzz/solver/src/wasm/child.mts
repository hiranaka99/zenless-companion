import { type Command, instantiate, type Reply } from './instance.js'

declare function postMessage(reply: Reply, transfer?: Transferable[]): void

let instance: ReturnType<typeof instantiate> | undefined
let run = 0

// Alternate ports so even hosts that drain one port in batches yield to
// cutoff, steal and stop. Nested browser timers would incur clamping.
const { port1, port2 } = new MessageChannel()
let next = port1
port1.onmessage = port2.onmessage = ({ data }: MessageEvent<number>) => {
  if (data !== run) return
  try {
    step()
  } catch (error) {
    postMessage({ run, ty: 'err', msg: String(error) })
  }
}

let nextReport = 0
let pending = false

function flush() {
  const { wasm, read } = instance!
  wasm.flush()
  const update = read()
  postMessage({ run, ty: 'progress', update }, [update.buffer])
  pending = false
  nextReport = performance.now() + 30
}

function step() {
  const { wasm } = instance!
  // Yield regularly for control messages. Keep the deltas in Rust across
  // yields unless the child goes idle (1) or finds a new best score (2).
  const deadline = performance.now() + 6
  let status: number
  do {
    status = wasm.step_slice(2048)
  } while (!status && performance.now() < deadline)
  pending = true
  if (status || performance.now() >= nextReport) flush()
  if (status !== 1) {
    next.postMessage(run)
    next = next === port1 ? port2 : port1
  }
}

onmessage = ({ data }: MessageEvent<Command>) => {
  let loading = false
  try {
    if (data.ty === 'work' && data.start) {
      run = data.run
      loading = true
      instance ??= instantiate(data.start.module)
      loading = false
      instance.write(data.start.init)
      instance.wasm.init()
      pending = false
      nextReport = performance.now() + 30
    }
    if (data.run !== run) return
    const { wasm, read, write } = instance!
    switch (data.ty) {
      case 'work':
        write(data.work)
        wasm.add_work()
        step()
        break
      case 'cutoff':
        wasm.raise_cutoff(data.value)
        break
      case 'steal': {
        wasm.steal()
        const update = read()
        postMessage({ run, ty: 'stolen', update }, [update.buffer])
        break
      }
      case 'stop':
        if (pending) flush()
        postMessage({ run, ty: 'stopped' })
        run = 0
    }
  } catch (error) {
    postMessage({
      run,
      ty: 'err',
      msg: String(error),
      ...(loading && { load: true }),
    })
  }
}

// A command that fails structured cloning never reaches onmessage.
globalThis.onmessageerror = () => {
  throw new Error('Could not decode Search command')
}
