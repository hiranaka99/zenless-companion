import type { AttributeKey } from '@zenless-companion/zzz/consts'
import type {
  Marker,
  SimulationReport,
} from '@zenless-companion/zzz/simulation'
import { cn } from 'cn'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNames } from '../useNames'
import { columns, plotColumn, timeScale } from './chartLayout'
import { clock, useFormats } from './format'
import { MarkerList } from './MarkerList'
import type { Reaction } from './markers'
import { joined, uptime } from './uptime'
import type { View } from './view'

type Periods = readonly { atMs: number; endMs: number; value?: number }[]
type Fight = Pick<SimulationReport, 'durationMs' | 'stuns'>

/** A name, its numbers and what the plot shows, on the axis of the fight */
function Row({
  id,
  icon,
  name,
  numbers,
  text,
  children,
}: {
  id: string
  icon?: ReactNode
  name: ReactNode
  /** The damage, the uptime and the uptime in Stuns */
  numbers: ReactNode[]
  /** The plot in words */
  text: ReactNode
  children: ReactNode
}) {
  return (
    <li
      data-row={id}
      className={cn(columns, 'items-center gap-y-1 text-sm leading-snug')}
    >
      {/* Keeps the Stuns out from behind the text while that is above the plot. */}
      <span
        aria-hidden
        className="col-span-full row-start-1 self-stretch bg-background @3xl:hidden"
      />
      <div className="col-span-2 col-start-1 row-start-1 flex min-w-0 items-center gap-2 @3xl:col-span-1">
        {icon}
        <span className="min-w-0 [overflow-wrap:anywhere]">{name}</span>
      </div>
      {numbers.map((number, i) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: these are the columns
          key={i}
          className={cn(
            'row-start-1 text-right',
            ['col-start-3', 'col-start-4', 'col-start-5'][i],
            i < 2 ? 'text-heading' : 'text-muted-foreground'
          )}
        >
          {number}
        </span>
      ))}
      {text}
      <div
        aria-hidden
        className={cn(
          plotColumn,
          'relative row-start-2 h-4 border-b @3xl:row-start-1'
        )}
      >
        {children}
      </div>
    </li>
  )
}

/** When something was on. A lower bar means fewer stacks */
export function PeriodRow({
  id,
  color,
  icon,
  name,
  damage,
  periods,
  max = 1,
  fight: { durationMs, stuns },
  view,
}: {
  id: string
  color: AttributeKey
  icon?: ReactNode
  name: ReactNode
  damage?: ReactNode
  periods: Periods
  max?: number
  fight: Fight
  view: View
}) {
  const { t } = useTranslation('page_simulate')
  const formats = useFormats()
  const names = useNames()
  const { at, showsPart } = timeScale(view)
  const share = (label: string, within: Periods) => (
    <>
      <span className="sr-only">{label} </span>
      {formats.share(uptime(periods, within))}
    </>
  )
  return (
    <Row
      id={id}
      icon={icon}
      name={name}
      numbers={[
        damage,
        share(t('effects.uptime'), [{ atMs: 0, endMs: durationMs }]),
        !!stuns.length && share(t('effects.inStun'), stuns),
      ]}
      text={
        <span className="sr-only">
          {t('effects.periods', {
            periods: names.list(
              joined(periods).map(({ atMs, endMs }) =>
                t('rotation.between', { from: clock(atMs), to: clock(endMs) })
              )
            ),
          })}
        </span>
      }
    >
      {periods.filter(showsPart).map(({ atMs, endMs, value = 1 }) => (
        <div
          key={atMs}
          className="absolute bottom-0 min-w-px"
          style={{
            ...at({ atMs, endMs }),
            height: `${(100 * Math.min(value, max)) / max}%`,
            background: `var(--${color})`,
          }}
        />
      ))}
    </Row>
  )
}

/** All moments of one kind of reaction */
export function ReactionRow({
  kind,
  markers,
  markerText,
  view,
}: {
  kind: Reaction['kind']
  markers: readonly Reaction[]
  markerText: (marker: Marker) => string
  view: View
}) {
  const { t } = useTranslation('page_simulate')
  const formats = useFormats()
  const { position, shows } = timeScale(view)
  const name = t(`markers.${kind}`)
  return (
    <Row
      id={`reaction:${kind}`}
      name={name}
      numbers={[
        <>
          <span className="sr-only">{t('effects.damage')} </span>
          {formats.damage(markers.reduce((sum, m) => sum + m.damage, 0))}
        </>,
        t('markers.count', { count: markers.length }),
      ]}
      text={<MarkerList label={name} texts={markers.map(markerText)} />}
    >
      {markers
        .filter(({ atMs }) => shows(atMs))
        .map(({ atMs, attribute }, i) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: markers are positions in time
            key={i}
            className="absolute inset-y-0 w-1.5 -translate-x-1/2 rounded-full ring-1 ring-background"
            style={{ left: position(atMs), background: `var(--${attribute})` }}
          />
        ))}
    </Row>
  )
}
