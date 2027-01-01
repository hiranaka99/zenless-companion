import type { PointerEvent } from 'react'

/** How far the pointer moves before a press becomes a drag. */
const threshold = 4
/** How close to the top or bottom of the window the page starts to scroll. */
const edge = 96

/** For each row, which also needs `data-drag-row`. */
export const dragRowClass =
  'bg-background in-data-dragging:not-data-dragged:transition-transform in-data-dragging:not-data-dragged:duration-200 motion-reduce:transition-none! data-dragged:relative data-dragged:z-10 data-dragged:bg-card data-dragged:shadow-lg'

/**
 * Lets the pointer that pressed a handle drag its row to another place.
 * Its parent may hold nothing but rows. The styles are set on the elements, so the list renders only after the drop.
 */
export function dragRow(
  { currentTarget: handle, pointerId, clientY: startY }: PointerEvent<Element>,
  { onStart, onDrop }: { onStart: () => void; onDrop: (index: number) => void }
) {
  const row = handle.closest<HTMLElement>('[data-drag-row]')
  const list = row?.parentElement
  if (!row || !list) return
  const rows = [...list.children] as HTMLElement[]
  const from = rows.indexOf(row)
  const listTop = () => list.getBoundingClientRect().top
  // Within the list, so that they stay right while the page scrolls.
  const startTop = listTop()
  const boxes = rows.map((item) => {
    const { top, height } = item.getBoundingClientRect()
    return { top: top - startTop, height }
  })
  const { top, height } = boxes[from]
  const last = boxes[boxes.length - 1]
  const lowest = last.top + last.height - height

  let y = startY
  let to = from
  let offset = 0
  let frame = 0
  const listeners = new AbortController()
  const { signal } = listeners

  function place() {
    const wanted = top + y - startY + startTop - listTop()
    const now = Math.min(Math.max(wanted, 0), lowest)
    offset = now - top
    // A row makes room once the dragged one covers its middle.
    const middle = (i: number) => boxes[i].top + boxes[i].height / 2
    to = from
    while (to > 0 && now < middle(to - 1)) to--
    if (to === from)
      while (to < rows.length - 1 && now + height > middle(to + 1)) to++
    rows.forEach((item, i) => {
      const shift =
        i === from
          ? offset
          : i > from && i <= to
            ? -height
            : i < from && i >= to
              ? height
              : 0
      item.style.transform = shift ? `translateY(${shift}px)` : ''
    })
  }

  function tick() {
    // Another page has opened.
    if (!list?.isConnected) return end(false)
    place()
    // Only towards an edge, as the handle can already be near one.
    const up = y - edge
    const down = y - (window.innerHeight - edge)
    if (up < 0 && y < startY && offset > -top)
      window.scrollBy({ top: up / 6, behavior: 'instant' })
    else if (down > 0 && y > startY && offset < lowest - top)
      window.scrollBy({ top: down / 6, behavior: 'instant' })
    frame = requestAnimationFrame(tick)
  }

  function end(drop: boolean) {
    listeners.abort()
    if (!frame || !row || !list) return
    cancelAnimationFrame(frame)
    if (drop) place()
    else to = from
    delete list.dataset['dragging']
    delete row.dataset['dragged']
    for (const item of rows) item.style.transform = ''
    if (to !== from) onDrop(to)
    // From where it was let go into its place.
    const passed =
      to > from
        ? boxes.slice(from + 1, to + 1)
        : boxes.slice(to, from).map(({ height }) => ({ height: -height }))
    const settled = passed.reduce((sum, { height }) => sum + height, 0)
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      row.animate(
        [
          { transform: `translateY(${offset - settled}px)` },
          { transform: 'none' },
        ],
        { duration: 150, easing: 'ease-out' }
      )
  }

  const on = (
    target: EventTarget,
    type: string,
    listener: (event: Event) => void
  ) => target.addEventListener(type, listener, { signal })
  handle.setPointerCapture(pointerId)
  on(handle, 'pointermove', (event) => {
    y = (event as globalThis.PointerEvent).clientY
    if (frame || Math.abs(y - startY) < threshold) return
    onStart()
    list.dataset['dragging'] = ''
    row.dataset['dragged'] = ''
    tick()
  })
  on(handle, 'pointerup', () => end(true))
  // Also when the browser takes the pointer away.
  on(handle, 'lostpointercapture', () => end(false))
  on(window, 'keydown', (event) => {
    if ((event as KeyboardEvent).key === 'Escape') end(false)
  })
}
