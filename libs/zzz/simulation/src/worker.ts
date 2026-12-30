import { type SimulationRequest, simulate } from './simulate.js'

export type WorkerRequest = SimulationRequest | 'finish'

let isStopped = false

onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  if (data === 'finish') {
    isStopped = true
    return
  }
  try {
    for await (const answer of simulate(data, () => isStopped)) {
      postMessage(answer)
      // Lets the worker receive `finish`.
      await new Promise((resolve) => setTimeout(resolve))
    }
  } catch (error) {
    // Only uncaught errors reach the page.
    setTimeout(() => {
      throw error
    })
  }
}
