import type { Period } from '@zenless-companion/zzz/simulation'
import { cn } from 'cn'
import {
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  useRef,
  useState,
} from 'react'
import type { View } from './view'

/**
 * Every row of the chart is a grid with these columns, so that all of them share
 * one time axis: a name, the plot, the damage, and the uptime in the fight and in
 * Stuns. Without the space for that, the plot is below the name and the numbers.
 */
export const columns =
  'grid grid-cols-[1.75rem_minmax(0,1fr)_3.25rem_2.875rem_2.875rem] gap-x-2 @3xl:grid-cols-[14rem_minmax(0,1fr)_3.5rem_3.25rem_3.25rem] @3xl:gap-x-3'
export const plotColumn =
  'col-start-2 col-end-[-1] cursor-crosshair @3xl:col-end-3'

/** Where a time or period is in the plot. Only draw those that it shows */
export const timeScale = (view: View) => {
  const position = (ms: number) =>
    `${(100 * (ms - view.atMs)) / (view.endMs - view.atMs)}%`
  return {
    position,
    shows: (ms: number) => ms >= view.atMs && ms <= view.endMs,
    showsPart: ({ atMs, endMs }: Period) =>
      endMs > view.atMs && atMs < view.endMs,
    at: ({ atMs, endMs }: Period): CSSProperties => {
      const from = Math.max(view.atMs, atMs)
      const ms = Math.min(view.endMs, endMs) - from
      return {
        left: position(from),
        width: `${(100 * ms) / (view.endMs - view.atMs)}%`,
      }
    },
  }
}

type Cursor = { ms: number; top: number; text: string }
type Described = { text: string; atMs?: number }

/**
 * A line that follows the pointer through all rows, with the time and what the
 * row below it has then. The values are all in the page as text, too. It stays
 * away from controls and text between the rows, which have `data-no-time`.
 * Dragging a mouse across the plot chooses a part of the time.
 * @param describe What the row with this `data-row` has at a time, or at the one
 * of a marker that is at most `nearMs` away
 */
export function TimeCursor({
  view,
  describe,
  describePart,
  onChoose,
  children,
}: {
  view: View
  describe: (row: string | undefined, ms: number, nearMs: number) => Described
  describePart: (part: Period) => string
  onChoose: (part: Period) => void
  children: ReactNode
}) {
  const plot = useRef<HTMLDivElement>(null)
  const start = useRef<{ x: number; ms: number } | undefined>(undefined)
  const [cursor, setCursor] = useState<Cursor>()
  const [part, setPart] = useState<Period>()
  const { position, at } = timeScale(view)

  /** The time below the pointer, unless it isn't above the plot */
  function timeAt({ clientX, target }: PointerEvent) {
    const box = plot.current?.getBoundingClientRect()
    if (!box?.width) return undefined
    const msPerPixel = (view.endMs - view.atMs) / box.width
    const ms = view.atMs + (clientX - box.left) * msPerPixel
    const isOver =
      ms >= view.atMs &&
      ms <= view.endMs &&
      !(target as Element).closest('[data-no-time]')
    return { ms, isOver, msPerPixel, top: box.top }
  }
  function follow(event: PointerEvent) {
    const { clientX, clientY, target, pointerType, currentTarget } = event
    const now = timeAt(event)
    if (!now) return
    // A finger is less precise, and hides what is right above it.
    const isTouch = pointerType === 'touch'
    const top = clientY - now.top - (isTouch ? 24 : 6)
    if (start.current && (part || Math.abs(clientX - start.current.x) > 6)) {
      currentTarget.setPointerCapture(event.pointerId)
      const ms = Math.min(view.endMs, Math.max(view.atMs, now.ms))
      const chosen = {
        atMs: Math.min(ms, start.current.ms),
        endMs: Math.max(ms, start.current.ms),
      }
      setPart(chosen)
      setCursor({ ms, top, text: describePart(chosen) })
      return
    }
    if (!now.isOver) {
      setCursor(undefined)
      return
    }
    const row = (target as Element).closest<HTMLElement>('[data-row]')
    const nearMs = (isTouch ? 14 : 9) * now.msPerPixel
    const { text, atMs = now.ms } = describe(
      row?.dataset['row'],
      now.ms,
      nearMs
    )
    setCursor({ ms: atMs, top, text })
  }
  function end() {
    start.current = undefined
    setPart(undefined)
  }
  // The view can change with a key while the pointer stays.
  const left =
    cursor && timeScale(view).shows(cursor.ms) ? position(cursor.ms) : undefined
  return (
    <div
      className={cn('relative', part && 'select-none')}
      onPointerMove={follow}
      onPointerDown={(event) => {
        const now = timeAt(event)
        // A finger scrolls the page.
        if (now?.isOver && event.pointerType === 'mouse' && !event.button)
          start.current = { x: event.clientX, ms: now.ms }
        follow(event)
      }}
      onPointerUp={() => {
        if (part) {
          onChoose(part)
          setCursor(undefined)
        }
        end()
      }}
      onPointerCancel={end}
      onPointerLeave={({ pointerType }) => {
        // A finger leaves with every tap.
        if (pointerType === 'mouse') setCursor(undefined)
      }}
    >
      {children}
      <div
        aria-hidden
        className={cn(columns, 'pointer-events-none absolute inset-0')}
      >
        <div ref={plot} className={cn(plotColumn, 'relative')}>
          {part && (
            <div
              className="absolute inset-y-0 border-primary border-x bg-primary/20"
              style={at(part)}
            />
          )}
          {cursor && left && (
            <>
              <div
                className="absolute inset-y-0 w-px bg-heading/70"
                style={{ left }}
              />
              {/* Moved by its own share of the width, it never leaves the plot. */}
              <span
                className="absolute w-max max-w-full rounded-sm border bg-popover px-2 py-0.5 text-[.8125rem] text-heading"
                style={{
                  left,
                  top: cursor.top,
                  transform: `translate(-${left}, -100%)`,
                }}
              >
                {cursor.text}
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
