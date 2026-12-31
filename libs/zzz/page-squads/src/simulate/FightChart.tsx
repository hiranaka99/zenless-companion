import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import type {
  Marker,
  Period,
  SimulationReport,
} from '@zenless-companion/zzz/simulation'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import { cn } from 'cn'
import { ChevronDownIcon } from 'lucide-react'
import { memo, Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { AgentPortrait } from '../AgentPortrait'
import { useNames } from '../useNames'
import { columns, plotColumn, TimeCursor, timeScale } from './chartLayout'
import { Effects } from './Effects'
import { FilterBar } from './FilterBar'
import { type Filters, usedGroups } from './filters'
import { clock, useFormats } from './format'
import { MarkerList, SkillIcon, useMarkerText } from './MarkerList'
import { anomalyRows, nearest, reactionRows, skillUses } from './markers'
import { skillGroups, skillIcon } from './skills'
import { valueAt } from './uptime'
import { useMoveNames } from './useMoveNames'
import {
  barMs,
  damageBars,
  digitsOf,
  isSameView,
  ticks,
  type View,
  wholeFight,
} from './view'

/** Damage, who is on the field and which effects are on, on one time axis */
export const FightChart = memo(function FightChart({
  report,
  inputs,
  view,
  onZoom,
  filters,
}: {
  report: SimulationReport
  inputs: string
  view: View
  onZoom: (part: Period) => void
  filters: Filters
}) {
  const { t } = useTranslation('page_simulate')
  const moveName = useMoveNames(report.agents.map(({ key }) => key))
  const digits = digitsOf(view)
  const markerText = useMarkerText(moveName, digits)
  const formats = useFormats()
  const names = useNames()
  const { durationMs, agents, visits, effects, stuns, daze } = report
  const bars = damageBars(report, view)
  const peak = bars.reduce((a, b) => (b.damage > a.damage ? b : a))
  const { at, position, shows, showsPart } = timeScale(view)
  const interval = ({ atMs, endMs }: Period) =>
    t('rotation.between', {
      from: clock(atMs, digits),
      to: clock(endMs, digits),
    })
  const scale = t('rotation.scale', { count: barMs(view) / 1000 })
  const anomalies = anomalyRows(report)
  const reactions = reactionRows(report)
  const uses = skillUses(report)
  const skills = uses.filter(({ group }) => !filters.hidden.includes(group))
  // The most important ones are on top.
  const drawn = [...skillGroups]
    .reverse()
    .flatMap((group) => skills.filter((use) => use.group === group))

  const dazeText = (ms: number) =>
    stuns.some(({ atMs, endMs }) => atMs <= ms && ms < endMs)
      ? t('rotation.stunBand')
      : t('rotation.daze', { share: formats.share(valueAt(daze, ms)) })

  function describe(row: string | undefined, ms: number, nearMs: number) {
    const [kind, id] = row?.split(':') ?? []
    const markers =
      kind === 'field'
        ? skills.filter(({ actor }) => actor === id)
        : kind === 'reaction'
          ? reactions.find((r) => r.kind === id)?.markers
          : undefined
    const marker = markers && nearest<Marker>(markers, ms, nearMs)
    return marker
      ? { text: markerText(marker), atMs: marker.atMs }
      : { text: describeTime(kind, id, ms) }
  }
  function describeTime(kind: string | undefined, id: string, ms: number) {
    const time = clock(ms, digits)
    const isNow = ({ atMs, endMs }: { atMs: number; endMs: number }) =>
      atMs <= ms && ms < endMs
    if (kind === 'damage') {
      const bar = bars.find(isNow) ?? bars[bars.length - 1]
      return t('rotation.slice', {
        time: interval(bar),
        damage: formats.damage(bar.damage),
      })
    }
    if (kind === 'daze') return `${time} · ${dazeText(ms)}`
    if (kind === 'field') {
      const visit = visits.find(isNow)
      return visit ? `${time} · ${names.agent(visit.key)}` : time
    }
    const effect = kind === 'effect' ? effects[Number(id)] : undefined
    const periods =
      effect?.periods ??
      (kind === 'anomaly' &&
        anomalies.find(({ attribute }) => attribute === id)?.periods)
    if (!periods) return time
    const now = effect?.periods.find(isNow)
    const state =
      now && effect && effect.max > 1
        ? t('effects.stacks', { count: now.value, max: effect.max })
        : t(periods.some(isNow) ? 'effects.on' : 'effects.off')
    return `${time} · ${state}`
  }

  return (
    <div className="@container space-y-1">
      <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm">
        {/* With enough space, it is next to the bars. */}
        <span className="@3xl:hidden">{scale}</span>
        <span className="ml-auto">
          {t('rotation.peak', {
            damage: formats.damage(peak.damage),
            time: interval(peak),
          })}
        </span>
      </div>
      <TimeCursor
        view={view}
        describe={describe}
        describePart={interval}
        onChoose={onZoom}
      >
        <div className="relative text-[.8125rem]">
          <Bands report={report} view={view} />
          <div role="img" aria-label={t('rotation.chart')}>
            <div
              data-row="damage"
              className={cn(columns, 'items-end text-sm leading-snug')}
            >
              <span className="hidden pb-1 @3xl:inline">{scale}</span>
              <div
                data-wheel="view"
                className={cn(plotColumn, 'border-b pt-6')}
              >
                <div className="relative h-18">
                  {bars.map((bar) => (
                    <div
                      key={bar.atMs}
                      className="absolute bottom-0 pr-px"
                      style={{
                        ...at(bar),
                        height: `${(100 * bar.damage) / (peak.damage || 1)}%`,
                      }}
                    >
                      <div className="h-full rounded-t-[1px] bg-foreground/80" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
            {!!daze.length && (
              <div
                data-row="daze"
                className={cn(columns, 'mt-2 items-end text-sm leading-snug')}
              >
                <span className="whitespace-nowrap max-@3xl:text-[.8125rem]">
                  {t('effects.daze')}
                </span>
                <DazePlot report={report} view={view} />
              </div>
            )}
            <div className="mt-1">
              {agents.map(({ key }) => (
                <div
                  key={key}
                  data-row={`field:${key}`}
                  className={cn(columns, 'items-center pt-0.5 text-sm')}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <AgentPortrait agent={key} className="size-7" />
                    <span className="hidden truncate @3xl:inline">
                      {names.agent(key)}
                    </span>
                  </div>
                  <div
                    data-wheel="view"
                    className={cn(plotColumn, 'relative h-9 border-b')}
                  >
                    {visits.map(
                      (visit, i) =>
                        visit.key === key &&
                        visit.endMs > visit.atMs &&
                        showsPart(visit) && (
                          <div
                            // biome-ignore lint/suspicious/noArrayIndexKey: visits are positions in time
                            key={i}
                            className="absolute bottom-1 h-2.5 min-w-px rounded-[2px]"
                            style={{
                              ...at(visit),
                              background: `var(--${getCharacterMeta(key).attribute})`,
                            }}
                          />
                        )
                    )}
                    {drawn
                      .filter(({ actor, atMs }) => actor === key && shows(atMs))
                      .map(({ atMs, move }, i) => (
                        <span
                          // biome-ignore lint/suspicious/noArrayIndexKey: markers are positions in time
                          key={i}
                          className="absolute top-0.5 w-max -translate-x-1/2"
                          style={{ left: position(atMs) }}
                        >
                          <SkillIcon move={move} />
                        </span>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
          {!!skills.length && (
            <MarkerList
              label={t('markers.skills')}
              texts={skills.map(markerText)}
            />
          )}
          <Axis view={view} />
          <div data-no-time className="relative bg-background pt-1">
            <FilterBar
              label={t('markers.filter')}
              filters={filters}
              choices={usedGroups(uses).map((group) => {
                const moves = uses
                  .filter((use) => use.group === group)
                  .map(({ move }) => move)
                // One for each look of the button
                const looks = new Map(moves.map((m) => [skillIcon(m), m]))
                return {
                  layer: group,
                  icon: [...looks].map(([src, move]) => (
                    <SkillIcon key={src} move={move} />
                  )),
                  name: t(`markers.groups.${group}`),
                }
              })}
            />
          </div>
          {!!(effects.length || anomalies.length || reactions.length) && (
            <section className="relative">
              <div data-no-time className="bg-background pt-6 pb-1">
                <h3 className="font-medium text-base text-heading">
                  {t('effects.title')}
                </h3>
                <p className="text-muted-foreground text-sm">
                  {t('effects.hint')}
                  {!isSameView(view, wholeFight(durationMs)) && (
                    <> {t('effects.whole')}</>
                  )}
                </p>
              </div>
              <Suspense fallback={<Skeleton className="mt-3 h-96" />}>
                <Effects
                  report={report}
                  inputs={inputs}
                  view={view}
                  filters={filters}
                  markerText={markerText}
                />
              </Suspense>
              <Axis view={view} />
            </section>
          )}
        </div>
      </TimeCursor>
      <DamageTable
        scale={scale}
        hasDaze={!!daze.length}
        rows={bars.map((bar) => [
          interval(bar),
          formats.damage(bar.damage),
          ...(daze.length ? [dazeText(bar.endMs - 1)] : []),
        ])}
      />
    </div>
  )
})

/** Fills up until the enemy is Stunned */
function DazePlot({
  report: { durationMs, daze },
  view: { atMs, endMs },
}: {
  report: SimulationReport
  view: View
}) {
  const path = daze.map(({ atMs, value }) => `H${atMs}V${1 - value}`).join('')
  return (
    <div data-wheel="view" className={cn(plotColumn, 'relative h-7 border-b')}>
      <svg
        aria-hidden
        className="absolute inset-0 size-full fill-muted-foreground"
        viewBox={`${atMs} 0 ${endMs - atMs} 1`}
        preserveAspectRatio="none"
      >
        <path d={`M0 1${path}H${durationMs}V1Z`} />
      </svg>
    </div>
  )
}

/** The Stuns, behind all rows */
function Bands({
  report: { stuns },
  view,
}: {
  report: SimulationReport
  view: View
}) {
  const { t } = useTranslation('page_simulate')
  const { at, showsPart } = timeScale(view)
  return (
    <div aria-hidden className={cn(columns, 'absolute inset-0')}>
      <div
        className={cn(
          plotColumn,
          'relative overflow-hidden text-muted-foreground'
        )}
      >
        {stuns.filter(showsPart).map((stun) => (
          <div
            key={stun.atMs}
            className="absolute inset-y-0 bg-accent"
            style={at(stun)}
          >
            <span className="absolute left-1/2 -translate-x-1/2">
              {t('rotation.stunBand')}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function Axis({ view }: { view: View }) {
  const { position } = timeScale(view)
  const shift = (ms: number) => {
    const share = (ms - view.atMs) / (view.endMs - view.atMs)
    return share < 0.05 ? '0' : share > 0.95 ? '-100%' : '-50%'
  }
  return (
    <div aria-hidden className={cn(columns, 'text-muted-foreground')}>
      <div className={cn(plotColumn, 'relative mt-1 h-5')}>
        {ticks(view).map((ms) => (
          <span
            key={ms}
            className="absolute"
            // In the middle of its time, but never outside of the plot
            style={{
              left: position(ms),
              transform: `translateX(${shift(ms)})`,
            }}
          >
            {clock(ms)}
          </span>
        ))}
      </div>
    </div>
  )
}

function DamageTable({
  scale,
  hasDaze,
  rows,
}: {
  scale: string
  hasDaze: boolean
  rows: string[][]
}) {
  const { t } = useTranslation('page_simulate')
  return (
    <details className="group text-sm">
      <summary className="flex min-h-11 w-fit cursor-pointer items-center gap-1.5 rounded-sm text-primary hover:underline md:min-h-8">
        {t('rotation.values')}
        <ChevronDownIcon aria-hidden className="size-4 group-open:rotate-180" />
      </summary>
      <div className="max-h-64 max-w-lg overflow-auto">
        <table className="w-full text-left">
          <thead className="sticky top-0 bg-background">
            <tr>
              <th className="py-2 font-medium">{t('rotation.time')}</th>
              <th className="text-right font-medium">{scale}</th>
              {hasDaze && (
                <th className="text-right font-medium">
                  {t('rotation.dazeAtEnd')}
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map(([time, damage, daze]) => (
              <tr key={time}>
                <th
                  scope="row"
                  className="py-1 font-normal text-muted-foreground"
                >
                  {time}
                </th>
                <td className="text-right">{damage}</td>
                {hasDaze && <td className="text-right">{daze}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
