import { useCallback, useSyncExternalStore } from 'react'

const widths = { sm: 640, md: 768, lg: 1024 }

/** Whether the window is narrower than a Tailwind breakpoint. */
export function useBelow(breakpoint: keyof typeof widths) {
  const query = `(max-width: ${widths[breakpoint] - 0.05}px)`
  return useSyncExternalStore(
    useCallback(
      (notify) => {
        const list = window.matchMedia?.(query)
        list?.addEventListener('change', notify)
        return () => list?.removeEventListener('change', notify)
      },
      [query]
    ),
    () => window.matchMedia?.(query).matches ?? false
  )
}
