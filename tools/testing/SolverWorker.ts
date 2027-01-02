import { execFileSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import {
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Worker as NodeWorker, workerData } from 'node:worker_threads'

// The bundled Node benchmark runs from the repository root.
const directory =
  workerData?.solverWorkerDirectory ??
  (typeof __dirname === 'string' ? __dirname : resolve('tools/testing'))
const root = resolve(directory, '../..')
const bundler = join(directory, 'bundleSolverWorker.mts')
const cache = join(root, 'tmp/solver-workers')

type Bundle = { source: string; inputs: string[] }

function fingerprint(inputs: string[]) {
  const hash = createHash('sha256')
  for (const file of [
    bundler,
    join(root, 'tsconfig.base.json'),
    join(root, 'yarn.lock'),
    ...inputs,
  ])
    hash.update(file).update('\0').update(readFileSync(file)).update('\0')
  return hash.digest('hex')
}

// Isolated test files and nested coordinators run in separate JS contexts.
// Validate the actual imports (including edits in watch mode) before reuse.
function workerSource(entry: string): string {
  const file = join(
    cache,
    createHash('sha256').update(entry).digest('hex') + '.json'
  )
  try {
    const saved: Bundle & { hash: string } = JSON.parse(
      readFileSync(file, 'utf8')
    )
    if (fingerprint(saved.inputs) === saved.hash) return saved.source
  } catch (error) {
    // The entry can be new or an old dependency can have been deleted.
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  // esbuild needs Node's native typed arrays, even when the caller uses jsdom.
  const bundle: Bundle = JSON.parse(
    execFileSync(process.execPath, [bundler, fileURLToPath(entry)], {
      encoding: 'utf8',
      // The simulation bundles every formula sheet and recorded action.
      maxBuffer: 64 * 2 ** 20,
    })
  )
  mkdirSync(cache, { recursive: true })
  // Parallel cold starts must only see complete bundles.
  const temp = file + '.' + randomUUID()
  writeFileSync(
    temp,
    JSON.stringify({ ...bundle, hash: fingerprint(bundle.inputs) })
  )
  try {
    renameSync(temp, file)
  } catch (error) {
    // Windows can't replace a bundle that another test is reading.
    if ((error as NodeJS.ErrnoException).code !== 'EPERM') throw error
    rmSync(temp)
  }
  return bundle.source
}

const bootstrap = `
      const { parentPort, workerData } = require('node:worker_threads')
      globalThis.postMessage = (data, transfer) => parentPort.postMessage(data, transfer)
      globalThis.onmessage = undefined
      parentPort.on('message', data => globalThis.onmessage({ data }))
      globalThis.Worker = require(workerData.solverWorkerDirectory + '/SolverWorker.ts').SolverWorker
`

export class SolverWorker extends NodeWorker {
  onmessage?: (event: MessageEvent) => void
  onerror?: (event: ErrorEvent) => void

  constructor(url: URL) {
    // Vite serves files outside the app root under /@fs/ in jsdom.
    const entry = url.pathname.startsWith('/@fs/')
      ? `file://${url.pathname.slice('/@fs'.length)}`
      : url.href
    super(bootstrap + workerSource(entry), {
      eval: true,
      execArgv: [],
      workerData: { solverWorkerDirectory: directory },
    })
    this.on('message', (data) =>
      this.onmessage?.(new MessageEvent('message', { data }))
    )
    this.on('error', (error) =>
      this.onerror?.(new ErrorEvent('error', { error, cancelable: true }))
    )
  }
}
