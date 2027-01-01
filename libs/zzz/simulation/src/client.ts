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

/**
 * How many searches run side by side. Where one ends depends on luck, and each
 * takes a processor core and about 250 MB.
 */
export function parallelSearches({
  hardwareConcurrency: cores = 1,
  deviceMemory: gigabytes = 8,
}: {
  hardwareConcurrency?: number
  /** Not in every browser, and never more than 8 */
  deviceMemory?: number
} = navigator) {
  if (gigabytes < 8) return 1
  return Math.min(3, Math.max(1, Math.floor(cores / 4)))
}

type Answer = Awaited<SimulationRun['result']>

/**
 * Simulate in workers, so that the page keeps responding. A search runs several
 * times if the device can do that, and the strongest rotation is the result.
 */
export function startSimulation(
  request: SimulationRequest,
  onProgress?: (progress: SearchProgress) => void,
  searches = parallelSearches()
): SimulationRun {
  const requests =
    request.type === 'search'
      ? Array.from({ length: searches }, (_, i) => ({
          ...request,
          seed: i + 1,
        }))
      : [request]
  const progress = new Map<number, SearchProgress>()
  const runs = requests.map((own, i) =>
    startWorker(own, (now) => {
      progress.set(i, now)
      report()
    })
  )
  /** Searches that didn't fail */
  const alive = new Set(runs.keys())
  for (const [i, { result }] of runs.entries())
    result.catch(() => alive.delete(i))
  /** The slowest one tells how long it takes. */
  function report() {
    const all = [...alive].flatMap((i) => progress.get(i) ?? [])
    if (all.length < alive.size) return
    onProgress?.({
      done: Math.min(...all.map(({ done }) => done)),
      best: Math.max(...all.map(({ best }) => best)),
    })
  }
  return {
    result: Promise.allSettled(runs.map((run) => run.result)).then(strongest),
    finish: () => {
      for (const run of runs) run.finish()
    },
    cancel: () => {
      for (const run of runs) run.cancel()
    },
  }
}

/** One failed search, for example without enough memory, leaves the others. */
function strongest(results: PromiseSettledResult<Answer>[]): Answer {
  const answers = results.flatMap((r) =>
    r.status === 'fulfilled' ? [r.value] : []
  )
  const [best] = answers
    .flatMap((answer) => ('report' in answer ? [answer] : []))
    .sort((a, b) => b.report.damage - a.report.damage)
  if (best) return best
  if (answers.length) return answers[0]
  throw (results[0] as PromiseRejectedResult).reason
}

function startWorker(
  request: SimulationRequest,
  onProgress: (progress: SearchProgress) => void
): SimulationRun {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), {
    type: 'module',
  })
  const send = (message: WorkerRequest) => worker.postMessage(message)
  const result = new Promise<Answer>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<SimulationAnswer>) => {
      if (data.type === 'progress') {
        onProgress(data.progress)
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
  })
  send(request)
  return {
    result,
    finish: () => send('finish'),
    cancel: () => worker.terminate(),
  }
}
