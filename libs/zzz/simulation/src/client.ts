import type { SearchProgress } from '@zenless-companion/zzz/formula'
import type { SimulationReport } from './report.js'
import type {
  SimulationAnswer,
  SimulationFailure,
  SimulationRequest,
} from './simulate.js'
import type { WorkerRequest } from './worker.js'

export type SimulationRun = {
  result: Promise<{ report: SimulationReport } | { failure: SimulationFailure }>
  /** Go on with the best rotation so far */
  finish: () => void
  /** `result` stays pending */
  cancel: () => void
}

/** Simulate in a worker, so that the page keeps responding. */
export function startSimulation(
  request: SimulationRequest,
  onProgress?: (progress: SearchProgress) => void
): SimulationRun {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), {
    type: 'module',
  })
  const send = (message: WorkerRequest) => worker.postMessage(message)
  const result = new Promise<Awaited<SimulationRun['result']>>(
    (resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<SimulationAnswer>) => {
        if (data.type === 'progress') {
          onProgress?.(data.progress)
          return
        }
        worker.terminate()
        resolve(
          data.type === 'report'
            ? { report: data.report }
            : { failure: data.failure }
        )
      }
      worker.onerror = (event) => {
        event.preventDefault()
        worker.terminate()
        reject(event.error ?? new Error(event.message))
      }
    }
  )
  send(request)
  return {
    result,
    finish: () => send('finish'),
    cancel: () => worker.terminate(),
  }
}
