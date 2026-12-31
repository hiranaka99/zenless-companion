import { Button } from '@zenless-companion/zzz/kit/button'
import type { SimulationReport } from '@zenless-companion/zzz/simulation'
import { cn } from 'cn'
import { ZoomInIcon, ZoomOutIcon } from 'lucide-react'
import { Slider } from 'radix-ui'
import { type PointerEvent, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { timeScale } from './chartLayout'
import { clock } from './format'
import {
  damageBars,
  isSameView,
  minViewMs,
  type View,
  viewFrom,
  wholeFight,
  zoomed,
} from './view'

const stepMs = 500

/** The whole fight in small, with the part that the chart shows */
export function ZoomBar({
  report,
  view,
  onChange,
}: {
  report: SimulationReport
  view: View
  onChange: (view: View) => void
}) {
  const { t } = useTranslation('page_simulate')
  const { durationMs, stuns } = report
  const all = wholeFight(durationMs)
  const isWhole = isSameView(view, all)
  const { at } = timeScale(all)
  const bars = damageBars(report, all)
  const peak = Math.max(...bars.map(({ damage }) => damage)) || 1
  const root = useRef<HTMLSpanElement>(null)
  /** Where the pointer took hold of the view */
  const held = useRef<{ x: number; atMs: number } | undefined>(undefined)

  // The slider would move its closest thumb instead.
  function hold(event: PointerEvent) {
    if (isWhole || event.button) return
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    held.current = { x: event.clientX, atMs: view.atMs }
  }
  function drag(event: PointerEvent) {
    const width = root.current?.clientWidth
    if (!held.current || !width) return
    event.stopPropagation()
    const { x, atMs } = held.current
    const moved = ((event.clientX - x) / width) * durationMs
    onChange(viewFrom(atMs + moved, view.endMs - view.atMs, durationMs))
  }
  function release(event: PointerEvent) {
    if (held.current) event.stopPropagation()
    held.current = undefined
  }

  const zoom = (times: number) => onChange(zoomed(view, times, durationMs))
  return (
    <div className="flex items-center gap-3">
      <Slider.Root
        ref={root}
        data-wheel="fight"
        className="relative flex h-11 min-w-0 flex-1 touch-none select-none items-center"
        max={durationMs}
        step={stepMs}
        minStepsBetweenThumbs={minViewMs / stepMs}
        value={[view.atMs, view.endMs]}
        onValueChange={([atMs, endMs]) => onChange({ atMs, endMs })}
      >
        <Slider.Track className="relative h-full grow overflow-hidden rounded-sm bg-card">
          <span aria-hidden>
            {stuns.map((stun) => (
              <span
                key={stun.atMs}
                className="absolute inset-y-0 bg-accent"
                style={at(stun)}
              />
            ))}
            {bars.map((bar) => (
              <span
                key={bar.atMs}
                className="absolute bottom-0 bg-muted-foreground/60"
                style={{ ...at(bar), height: `${(90 * bar.damage) / peak}%` }}
              />
            ))}
          </span>
          <Slider.Range
            className={cn(
              'absolute h-full border-primary border-y bg-primary/15',
              !isWhole && 'cursor-grab active:cursor-grabbing'
            )}
            onPointerDown={hold}
            onPointerMove={drag}
            onPointerUp={release}
            onPointerCancel={release}
          />
        </Slider.Track>
        {[
          { ms: view.atMs, name: t('zoom.from'), side: 'start' },
          { ms: view.endMs, name: t('zoom.to'), side: 'end' },
        ].map(({ ms, name, side }) => (
          <Slider.Thumb
            key={side}
            aria-label={name}
            aria-valuetext={clock(ms, 1)}
            // Both stay outside of the view, with room for a finger there.
            className={cn(
              'relative block h-11 w-2.5 cursor-ew-resize bg-primary outline-none ring-ring before:absolute before:inset-y-3.5 before:left-1/2 before:w-0.5 before:-translate-x-1/2 before:rounded-full before:bg-primary-foreground after:absolute after:inset-y-0 after:w-8 hover:ring-2 focus-visible:ring-4',
              side === 'start'
                ? '-translate-x-1/2 rounded-l-sm after:right-0'
                : 'translate-x-1/2 rounded-r-sm after:left-0'
            )}
          />
        ))}
      </Slider.Root>
      <div className="flex">
        <Button
          variant="ghost"
          size="icon"
          className="size-11 text-primary"
          aria-label={t('zoom.out')}
          title={t('zoom.out')}
          disabled={isWhole}
          onClick={() => zoom(2)}
        >
          <ZoomOutIcon aria-hidden />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-11 text-primary"
          aria-label={t('zoom.in')}
          title={t('zoom.in')}
          disabled={view.endMs - view.atMs <= minViewMs}
          onClick={() => zoom(1 / 2)}
        >
          <ZoomInIcon aria-hidden />
        </Button>
      </div>
    </div>
  )
}
