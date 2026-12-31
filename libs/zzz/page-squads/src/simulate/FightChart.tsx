import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import type { SimulationReport } from '@zenless-companion/zzz/simulation'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import { cn } from 'cn'
import { ChevronDownIcon } from 'lucide-react'
import { Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { AgentPortrait } from '../AgentPortrait'
import { useNames } from '../useNames'
import { columns, plotColumn, TimeCursor, timeScale } from './chartLayout'
import { anomalyRows, Effects } from './Effects'
import type { FightPart } from './fightParts'
import { clock, useFormats } from './format'

/** Damage, who is on the field and which effects are on, on one time axis */
export function FightChart({
  report,
  inputs,
  part,
}: {
  report: SimulationReport
  inputs: string
  part: FightPart
}) {
  const { t } = useTranslation('page_simulate')
  const formats = useFormats()
  const names = useNames()
  const { durationMs, sliceMs, slices, agents, visits, effects } = report
  const peak = Math.max(...slices)
  const { at } = timeScale(durationMs)
  const interval = (i: number) =>
    t('rotation.between', {
      from: clock(i * sliceMs),
      to: clock((i + 1) * sliceMs),
    })
  const scale = t('rotation.scale', { count: sliceMs / 1000 })
  const anomalies = anomalyRows(report)

  function describe(row: string | undefined, ms: number) {
    const time = clock(ms)
    const isNow = ({ atMs, endMs }: { atMs: number; endMs: number }) =>
      atMs <= ms && ms < endMs
    const [kind, id] = row?.split(':') ?? []
    if (kind === 'damage') {
      const i = Math.min(slices.length - 1, Math.floor(ms / sliceMs))
      return t('rotation.slice', {
        time: interval(i),
        damage: formats.damage(slices[i]),
      })
    }
    if (kind === 'field') {
      const visit = visits.find(isNow)
      return visit && `${time} · ${names.agent(visit.key)}`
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
        <span className="text-muted-foreground">{scale}</span>
        <span>
          {t('rotation.peak', {
            damage: formats.damage(peak),
            time: interval(slices.indexOf(peak)),
          })}
        </span>
      </div>
      <TimeCursor durationMs={durationMs} describe={describe}>
        <div className="relative text-[.8125rem]">
          <Bands report={report} part={part} />
          <div role="img" aria-label={t('rotation.chart')}>
            <div data-row="damage" className={columns}>
              <div
                className={cn(
                  plotColumn,
                  'relative flex h-24 items-end gap-px border-b pt-6'
                )}
              >
                {slices.map((damage, i) => (
                  <div
                    // biome-ignore lint/suspicious/noArrayIndexKey: slices are positions in time
                    key={i}
                    className={cn(
                      'flex-1 rounded-t-[1px] bg-foreground/80',
                      ((i + 1) * sliceMs <= part.atMs ||
                        i * sliceMs >= part.endMs) &&
                        'opacity-40'
                    )}
                    style={{ height: `${(100 * damage) / (peak || 1)}%` }}
                  />
                ))}
              </div>
            </div>
            <div data-row="field" className="mt-1 space-y-1">
              {agents.map(({ key }) => (
                <div key={key} className={cn(columns, 'items-center text-sm')}>
                  <div className="flex min-w-0 items-center gap-2">
                    <AgentPortrait agent={key} className="size-7" />
                    <span className="hidden truncate @2xl:inline">
                      {names.agent(key)}
                    </span>
                  </div>
                  <div className={cn(plotColumn, 'relative h-7 border-b')}>
                    {visits.map(
                      (visit, i) =>
                        visit.key === key &&
                        visit.endMs > visit.atMs && (
                          <div
                            // biome-ignore lint/suspicious/noArrayIndexKey: visits are positions in time
                            key={i}
                            className={cn(
                              'absolute inset-y-1 min-w-px rounded-[2px] transition-opacity duration-200 motion-reduce:transition-none',
                              (visit.atMs < part.atMs ||
                                visit.atMs >= part.endMs) &&
                                'opacity-40'
                            )}
                            style={{
                              ...at(visit),
                              background: `var(--${getCharacterMeta(key).attribute})`,
                            }}
                          />
                        )
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <Axis durationMs={durationMs} />
          {!!(effects.length || anomalies.length) && (
            <section className="relative">
              <div className="bg-background pt-6 pb-1">
                <h3 className="font-medium text-base text-heading">
                  {t('effects.title')}
                </h3>
                <p className="text-muted-foreground text-sm">
                  {t('effects.hint')}
                </p>
              </div>
              <Suspense fallback={<Skeleton className="mt-3 h-96" />}>
                <Effects report={report} inputs={inputs} />
              </Suspense>
              <Axis durationMs={durationMs} />
            </section>
          )}
        </div>
      </TimeCursor>
      <DamageTable
        scale={scale}
        rows={slices.map((damage, i) => [interval(i), formats.damage(damage)])}
      />
    </div>
  )
}

/** The Stuns and the chosen part of the fight, behind all rows */
function Bands({
  report: { durationMs, stuns },
  part,
}: {
  report: SimulationReport
  part: FightPart
}) {
  const { t } = useTranslation('page_simulate')
  const { at } = timeScale(durationMs)
  return (
    <div aria-hidden className={cn(columns, 'absolute inset-0')}>
      <div
        className={cn(
          plotColumn,
          'relative overflow-hidden text-muted-foreground'
        )}
      >
        {stuns.map((stun) => (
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
        <div
          className="absolute inset-y-0 border-primary border-x bg-primary/10"
          style={at(part)}
        />
      </div>
    </div>
  )
}

function Axis({ durationMs }: { durationMs: number }) {
  const { position } = timeScale(durationMs)
  const marks = Array.from(
    { length: Math.ceil(durationMs / 30000) },
    (_, i) => i * 30000
  )
  return (
    <div aria-hidden className={cn(columns, 'text-muted-foreground')}>
      <div className={cn(plotColumn, 'relative mt-1 h-5')}>
        {marks.map((ms, i) => (
          <span
            key={ms}
            className={cn(
              'absolute',
              i > 0 && '-translate-x-1/2',
              marks.length > 4 && i % 2 === 1 && 'hidden @2xl:inline'
            )}
            style={{ left: position(ms) }}
          >
            {clock(ms)}
          </span>
        ))}
        <span className="absolute right-0">{clock(durationMs)}</span>
      </div>
    </div>
  )
}

function DamageTable({ scale, rows }: { scale: string; rows: string[][] }) {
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
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map(([time, damage]) => (
              <tr key={time}>
                <th
                  scope="row"
                  className="py-1 font-normal text-muted-foreground"
                >
                  {time}
                </th>
                <td className="text-right">{damage}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
