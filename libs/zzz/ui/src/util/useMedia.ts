import { useCallback, useSyncExternalStore } from 'react'

/** Whether a media query matches. False where the browser can't tell. */
export function useMedia(query: string) {
  return useSyncExternalStore(
    useCallback(
      (notify) => {
        const list = window.matchMedia?.(query)
        list?.addEventListener('change', notify)
        return () => list?.removeEventListener('change', notify)
      },
      [query]
    ),
    () => !!window.matchMedia?.(query).matches
  )
}
