import { defaultWorkerCount } from '@zenless-companion/zzz/ui/components'
import { useSyncExternalStore } from 'react'

let chosenWorkers: number | undefined
const listeners = new Set<() => void>()

export function setWorkers(count: number) {
  chosenWorkers = count
  for (const listener of listeners) listener()
}

/** How many workers search. Until the page is closed, as it isn't saved. */
export const useWorkers = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => chosenWorkers ?? defaultWorkerCount()
  )
