import { cn } from 'cn'
import {
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  useRef,
  useState,
} from 'react'
import { clock } from './format'

/**
 * Every row of the chart is a grid with these columns, so that all of them share
 * one time axis: a name, the plot, and the uptime in the fight and in Stuns.
 * Without the space for that, the plot is below the name and the uptimes.
 */
export const columns =
  'grid grid-cols-[1.75rem_minmax(0,1fr)_3.25rem_3.25rem] gap-x-3 @2xl:grid-cols-[14rem_minmax(0,1fr)_3.25rem_3.25rem]'
export const plotColumn = 'col-start-2 col-end-[-1] @2xl:col-end-3'

/** Where a time or period is in the plot */
export const timeScale = (durationMs: number) => {
  const position = (ms: number) => `${(100 * ms) / durationMs}%`
  return {
    position,
    at: ({ atMs, endMs }: { atMs: number; endMs: number }): CSSProperties => ({
      left: position(atMs),
      width: position(endMs - atMs),
    }),
  }
}

type Cursor = { ms: number; top: number; text: string }

/**
 * A line that follows the pointer through all rows, with the time and what the
 * row below it has then. The values are all in the page as text, too.
 * @param describe What the row with this `data-row` has at a time
 */
export function TimeCursor({
  durationMs,
  describe,
  children,
}: {
  durationMs: number
  describe: (row: string | undefined, ms: number) => string | undefined
  children: ReactNode
}) {
  const plot = useRef<HTMLDivElement>(null)
  const [cursor, setCursor] = useState<Cursor>()
  function follow({ clientX, clientY, target }: PointerEvent) {
    const box = plot.current?.getBoundingClientRect()
    if (!box?.width) return
    const ms = ((clientX - box.left) / box.width) * durationMs
    if (ms < 0 || ms > durationMs) {
      setCursor(undefined)
      return
    }
    const row = (target as Element).closest<HTMLElement>('[data-row]')
    setCursor({
      ms,
      top: clientY - box.top,
      text: describe(row?.dataset['row'], ms) ?? clock(ms),
    })
  }
  const isLate = !!cursor && cursor.ms > durationMs / 2
  return (
    <div
      className="relative"
      onPointerMove={follow}
      onPointerDown={follow}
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
          {cursor && (
            <div
              className="absolute inset-y-0 w-px bg-heading/70"
              style={{ left: `${(100 * cursor.ms) / durationMs}%` }}
            >
              <span
                className={cn(
                  'absolute -translate-y-full whitespace-nowrap rounded-sm border bg-popover px-2 py-0.5 text-[.8125rem] text-heading',
                  isLate ? 'right-2' : 'left-2'
                )}
                style={{ top: cursor.top - 6 }}
              >
                {cursor.text}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
