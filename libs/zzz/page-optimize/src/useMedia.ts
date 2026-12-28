import { useCallback, useSyncExternalStore } from 'react'

/** Whether a media query matches. Without support for them, none does. */
function useMedia(query: string) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const media = window.matchMedia?.(query)
      media?.addEventListener('change', onChange)
      return () => media?.removeEventListener('change', onChange)
    },
    [query]
  )
  return useSyncExternalStore(
    subscribe,
    () => !!window.matchMedia?.(query).matches
  )
}

/** Room for the settings next to the results. The same as `lg` in classes. */
export const useWide = () => useMedia('(min-width: 1024px)')
/** The same as without `sm` in classes. */
export const usePhone = () => useMedia('(max-width: 639.95px)')
