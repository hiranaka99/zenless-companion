import type { OptimizeResponse, StopRequest } from '../coordinator.js'
import type { OptimizeRequest } from '../request.js'
import { decode, encode } from './codec.js'
import { type Command, instantiate, type Reply } from './instance.js'

declare function postMessage(response: OptimizeResponse): void

async function compile() {
  const url = new URL(
    '../../wasm/target/wasm32-unknown-unknown/release/zzz_search.wasm',
    import.meta.url
  )
  if (url.protocol === 'file:')
    return WebAssembly.compile(
      process.getBuiltinModule('node:fs').readFileSync(url)
    )
  const response = await fetch(url)
  if (!response.ok)
    throw new Error(`Could not load Search WASM (${response.status})`)
  return WebAssembly.compile(await response.arrayBuffer())
}

let compiled: Promise<WebAssembly.Module> | undefined
let instance: ReturnType<typeof instantiate> | undefined
const cold = new WeakSet<Worker>()
// The runner disposes the whole coordinator after 30 seconds. Expire
// surplus children too when later Searches use fewer workers.
const idle = new Map<Worker, ReturnType<typeof setTimeout>>()

function release(worker: Worker, pendingStop?: number) {
  const timeout = setTimeout(dispose, 30_000)
  function dispose() {
    clearTimeout(timeout)
    idle.delete(worker)
    worker.terminate()
  }
  worker.onerror = worker.onmessageerror = dispose
  if (pendingStop !== undefined) {
    // A cold script must not hold up Stop or the next Search. Make it
    // available for reuse only after it has consumed the queued Stop.
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.run !== pendingStop) return
      if (data.ty === 'err') dispose()
      if (data.ty === 'stopped') {
        cold.delete(worker)
        clearTimeout(timeout)
        release(worker)
      }
    }
  } else {
    worker.onmessage = null
    idle.set(worker, timeout)
  }
}

let serial = 0
let stop: (() => void) | undefined
onmessage = async ({ data }: MessageEvent<OptimizeRequest | StopRequest>) => {
  if (data.ty === 'stop') {
    stop?.()
    return
  }
  const run = ++serial
  const children: Worker[] = []
  const started = new Set<Worker>()
  let done = false
  function finish(response: OptimizeResponse) {
    if (done) return
    done = true
    stop = undefined
    for (const child of children) {
      if (response.ty === 'err') child.terminate()
      else
        release(child, started.has(child) && cold.has(child) ? run : undefined)
    }
    postMessage(response)
  }
  let loading = true
  try {
    stop = () => {
      postMessage({
        ty: 'progress',
        total: 0,
        remaining: 0,
        computed: 0,
        skipped: 0,
        failed: 0,
      })
      finish({ ty: 'result', builds: [] })
    }
    // A stopped Search can leave a compilation in flight. Share it on
    // reuse, but allow another attempt if that compilation fails.
    const module = await (compiled ??= compile().catch((error) => {
      compiled = undefined
      throw error
    }))
    if (done) return
    const { wasm, read, write } = (instance ??= instantiate(module))
    loading = false
    const { names, bytes } = encode(data)
    // Load cold scripts while Rust normalizes and specializes the Search.
    // The exact worker count (including NaN fallback) is known only after
    // preparation. Cap speculative starts at available cores and raw builds.
    const prewarm = Math.min(
      data.numWorkers,
      globalThis.navigator?.hardwareConcurrency || 8,
      names.reduce((count, slot) => count * slot.length, 1)
    )
    for (let id = 0; id < prewarm; id++) acquire(id)
    write(bytes)
    const count = wasm.prepare(data.numWorkers)
    if (count < 0) throw new Error(new TextDecoder().decode(read()))
    const init = read()
    const available = new Set(Array.from({ length: count }, (_, id) => id))
    let cutoff = wasm.cutoff()
    let nextReport = 0
    function report(final: boolean) {
      if (!final && performance.now() < nextReport) return
      nextReport = performance.now() + 50
      wasm.snapshot()
      const { progress, builds } = decode(read(), names)
      postMessage({ ty: 'progress', ...progress })
      if (final) finish({ ty: 'result', builds })
    }
    // Drain started workers through their stop acknowledgements. Scores
    // posted before that barrier still belong to this run.
    const stopping = new Set<Worker>()
    stop = () => {
      stop = undefined
      try {
        wasm.stop()
        for (const worker of started) {
          if (!cold.has(worker)) stopping.add(worker)
          worker.postMessage({ run, ty: 'stop' } satisfies Command)
        }
        if (!stopping.size) report(true)
      } catch (error) {
        finish({ ty: 'err', msg: String(error) })
      }
    }

    function acquire(id: number) {
      loading = true
      const warm = idle.keys().next().value
      if (warm) {
        clearTimeout(idle.get(warm))
        idle.delete(warm)
      }
      const worker =
        warm ??
        new Worker(new URL('./child.mts', import.meta.url), {
          type: 'module',
        })
      loading = false
      children[id] = worker
      if (!warm) cold.add(worker)
      worker.onerror = (event) => {
        event.preventDefault()
        finish({
          ty: 'err',
          msg: event.message || String(event.error),
          ...(cold.has(worker) && { load: true }),
        })
      }
      worker.onmessageerror = () =>
        finish({ ty: 'err', msg: 'Could not decode Search update' })
      worker.onmessage = ({ data }: MessageEvent<Reply>) => {
        if (done || data.run !== run) return
        if (stopping.size === 0 || data.ty === 'stopped') cold.delete(worker)
        if (data.ty === 'err') return finish(data)
        try {
          if (data.ty === 'stopped') {
            if (stopping.delete(worker) && !stopping.size) report(true)
            return
          }
          write(data.update)
          if (data.ty === 'stolen') wasm.on_stolen_work(id)
          else if (wasm.on_worker_progress(id)) available.add(id)
          if (!stopping.size) dispatch()
        } catch (error) {
          finish({
            ty: 'err',
            msg: String(error),
            ...(loading && { load: true }),
          })
        }
      }
      return worker
    }
    function dispatch() {
      const value = wasm.cutoff()
      if (value > cutoff) {
        cutoff = value
        for (const worker of started)
          worker.postMessage({ run, ty: 'cutoff', value } satisfies Command)
      }
      for (const id of available) {
        if (!wasm.next_assignment(id)) continue
        available.delete(id)
        const work = read()
        const worker = children[id] ?? acquire(id)
        const start = started.has(worker) ? undefined : { module, init }
        started.add(worker)
        worker.postMessage({ run, ty: 'work', work, start } satisfies Command, [
          work.buffer,
        ])
      }
      if (wasm.finished()) return report(true)
      if (available.size)
        for (let id = wasm.request_steal(); id >= 0; id = wasm.request_steal())
          children[id].postMessage({ run, ty: 'steal' } satisfies Command)
      report(false)
    }
    dispatch()
  } catch (error) {
    finish({ ty: 'err', msg: String(error), ...(loading && { load: true }) })
  }
}

globalThis.onmessageerror = () => {
  postMessage({ ty: 'err', msg: 'Could not decode Search request' })
}
