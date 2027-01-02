import { useLayoutEffect, useRef, useState } from 'react'

// Wide Setup and Character Mechanics share the space beside the stat panel.
// On narrower screens both layouts already fit only one column.
const setupInset = 320 + 16 + 2 * 24 // stat panel, gap and page padding

const columns = (width: number, minWidth: number, gap: number) =>
  Math.max(1, Math.floor((width + gap) / (minWidth + gap)))

export function useSetupColumns(minWidth: number, gap: number) {
  const ref = useRef<HTMLDivElement>(null)
  const [count, setCount] = useState(() =>
    columns(window.innerWidth - setupInset, minWidth, gap)
  )
  useLayoutEffect(() => {
    const node = ref.current!
    const measure = () => {
      const width = node.clientWidth
      // A hidden Setup tab has zero width. Keep its columns in place.
      if (width) setCount(columns(width, minWidth, gap))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [minWidth, gap])
  return { ref, count }
}
