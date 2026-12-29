import { useMedia } from './useMedia'

/** Keep the roster and gear swap batch sizes at their original widths. */
export function useMediaQueryUp() {
  const sm = useMedia('(min-width: 600px)')
  const md = useMedia('(min-width: 900px)')
  const lg = useMedia('(min-width: 1200px)')
  const xl = useMedia('(min-width: 1536px)')
  if (xl) return 'xl'
  if (lg) return 'lg'
  if (md) return 'md'
  if (sm) return 'sm'
  return 'xs'
}
