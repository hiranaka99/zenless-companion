import { useEffect, useRef, useState } from 'react'

type Result<Found> = {
  found: readonly Found[]
  state: 'working' | 'done' | 'failed'
}

/** Leaves the rows alone for a moment, so that they don't jump at every step. */
const showEveryMs = 100

/**
 * Works through the inputs one after another, and gives the results so far.
 * They belong to the input object: replacing one drops its results and stops
 * the work on it, and the finished results of the others stay.
 * @param find Works in small steps, and ends once the signal is aborted.
 */
export function useUpgradeWork<Input extends object, Found>(
  inputs: readonly Input[],
  find: (input: Input, signal: AbortSignal) => AsyncIterable<Found[]>
): ReadonlyMap<Input, Result<Found>> {
  const [shown, setShown] = useState<ReadonlyMap<Input, Result<Found>>>(
    new Map()
  )
  const latest = useRef(shown)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const results = new Map<Input, Result<Found>>()
    for (const input of inputs) {
      const result = latest.current.get(input)
      if (result?.state === 'done') results.set(input, result)
    }
    // Keep completed work across edits even between two screen updates.
    latest.current = results
    let shownAt = 0
    function show() {
      setShown(new Map(results))
      shownAt = performance.now()
    }
    async function work() {
      const pending = inputs.filter((input) => !results.has(input))
      if (!pending.length && results.size) show()
      for (const input of pending) {
        const found: Found[] = []
        let state: Result<Found>['state'] = 'done'
        try {
          for await (const step of find(input, signal)) {
            if (signal.aborted) return
            found.push(...step)
            if (performance.now() - shownAt < showEveryMs) continue
            results.set(input, { found: [...found], state: 'working' })
            show()
          }
        } catch (error) {
          if (!signal.aborted) console.error(error)
          state = 'failed'
        }
        if (signal.aborted) return
        results.set(input, { found, state })
        if (
          input === pending.at(-1) ||
          performance.now() - shownAt >= showEveryMs
        )
          show()
      }
    }
    void work()
    return () => controller.abort()
  }, [inputs, find])
  return shown
}
