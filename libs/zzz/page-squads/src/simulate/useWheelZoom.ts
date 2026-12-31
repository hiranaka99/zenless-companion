import { type RefObject, useEffect, useRef } from 'react'
import { isSameView, type View, zoomed } from './view'

/** Without a break this long, turning the wheel is one movement. */
const breakMs = 300

/**
 * Zooms around the pointer with the mouse wheel, over the parts of the element
 * that have `data-wheel`. It says whether their width is that of the whole
 * `fight` or of the visible `view`. Everywhere else, the wheel scrolls the page
 * unless Ctrl is held, which is also what browsers report for a pinch on a
 * trackpad. A movement that scrolls the page goes on when it gets here, and one
 * that zooms doesn't scroll at the end.
 */
export function useWheelZoom(
  element: RefObject<HTMLElement | null>,
  view: View,
  durationMs: number,
  onChange: (view: View) => void
) {
  const latest = useRef({ view, durationMs, onChange })
  useEffect(() => {
    latest.current = { view, durationMs, onChange }
  })
  useEffect(() => {
    const root = element.current
    if (!root) return undefined
    let last = { zooms: false, at: Number.NEGATIVE_INFINITY }

    function turn(event: WheelEvent) {
      const { view, durationMs, onChange } = latest.current
      const { clientX, ctrlKey, metaKey, deltaX, deltaY, deltaMode } = event
      const over = (event.target as Element).closest<HTMLElement>(
        '[data-wheel]'
      )
      const isForced = ctrlKey || metaKey
      const plot = over ?? root?.querySelector('[data-wheel="view"]')
      const box = plot?.getBoundingClientRect()
      const isSideways = Math.abs(deltaX) > Math.abs(deltaY)
      if (!box?.width || isSideways || !deltaY || !(over || isForced)) {
        last = { zooms: false, at: event.timeStamp }
        return
      }
      const share = Math.min(1, Math.max(0, (clientX - box.left) / box.width))
      const atMs =
        over?.dataset['wheel'] === 'fight'
          ? share * durationMs
          : view.atMs + share * (view.endMs - view.atMs)
      // A pinch has much smaller steps than a wheel. Some count in lines.
      const steps = deltaMode ? deltaY / 3 : deltaY / 100
      const isPinch = ctrlKey && Math.abs(steps) < 0.5
      const power = Math.min(1, Math.max(-1, isPinch ? steps * 4 : steps))
      const next = zoomed(view, 1.25 ** power, durationMs, atMs)
      const changes = !isSameView(next, view)
      const goesOn = event.timeStamp - last.at < breakMs
      const zooms = isForced || (goesOn ? last.zooms : changes)
      last = { zooms, at: event.timeStamp }
      if (!zooms) return
      event.preventDefault()
      if (!changes) return
      // Several can come before the next render.
      latest.current = { view: next, durationMs, onChange }
      onChange(next)
    }
    function turnElsewhere({ target, timeStamp }: WheelEvent) {
      if (!root?.contains(target as Node))
        last = { zooms: false, at: timeStamp }
    }
    // React listens without a way to keep the page from scrolling.
    root.addEventListener('wheel', turn, { passive: false })
    window.addEventListener('wheel', turnElsewhere, { passive: true })
    return () => {
      root.removeEventListener('wheel', turn)
      window.removeEventListener('wheel', turnElsewhere)
    }
  }, [element])
}
