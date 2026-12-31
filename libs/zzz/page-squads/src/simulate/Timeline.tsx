import { Button } from '@zenless-companion/zzz/kit/button'
import type { SimulationReport, Visit } from '@zenless-companion/zzz/simulation'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import { cn } from 'cn'
import { ChevronDownIcon } from 'lucide-react'
import { type CSSProperties, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AgentPortrait } from '../AgentPortrait'
import { useNames } from '../useNames'
import { type FightPart, fightParts } from './fightParts'
import { clock, useFormats, visitTime } from './format'
import { Options } from './Options'
import { type MoveNames, useMoveNames } from './useMoveNames'

/** The whole fight as a chart, and what everyone does in one part of it. */
export function Timeline({ report }: { report: SimulationReport }) {
  const { t } = useTranslation('page_simulate')
  const [chosen, setChosen] = useState(0)
  const [all, setAll] = useState(false)
  const preview = 8
  const moveName = useMoveNames(report.agents.map(({ key }) => key))
  const parts = fightParts(report)
  const index = Math.min(chosen, parts.length - 1)
  const part = parts[index]
  const visits = report.visits.filter(
    ({ atMs }) => atMs >= part.atMs && atMs < part.endMs
  )
  return (
    <div className="space-y-4">
      <Chart report={report} part={part} />
      <Options
        wrap
        label={t('rotation.part')}
        value={index}
        onChange={(i) => {
          setChosen(i)
          setAll(false)
        }}
        options={parts.map(({ atMs, endMs, stunned }, i) => [
          i,
          t(stunned ? 'rotation.stun' : 'rotation.between', {
            from: clock(atMs),
            to: clock(endMs),
          }),
        ])}
      />
      <ol className="divide-y border-y text-sm">
        {visits.slice(0, all ? undefined : preview).map((visit, i) => (
          <VisitRow
            // biome-ignore lint/suspicious/noArrayIndexKey: simultaneous visits are ordered by position
            key={i}
            visit={visit}
            time={visitTime(visits, i)}
            moveName={moveName}
          />
        ))}
      </ol>
      {visits.length > preview && (
        <Button
          className="h-11 text-primary md:h-9"
          variant="ghost"
          aria-expanded={all}
          onClick={() => setAll(!all)}
        >
          {all
            ? t('rotation.less')
            : t('rotation.all', { count: visits.length })}
        </Button>
      )}
    </div>
  )
}

function VisitRow({
  visit: { key, moves },
  time,
  moveName,
}: {
  visit: Visit
  time: string
  moveName: MoveNames
}) {
  const { t } = useTranslation('page_simulate')
  const names = useNames()
  // Hits of one skill are separate moves, but the player just keeps attacking.
  const skills: { name: string; count: number }[] = []
  for (const move of moves) {
    const name = moveName(move)
    const last = skills.at(-1)
    if (last?.name === name) last.count++
    else skills.push({ name, count: 1 })
  }
  return (
    <li className="grid grid-cols-[4.5rem_2rem_minmax(0,1fr)] items-center gap-x-3 py-2 sm:grid-cols-[4.5rem_2rem_8rem_minmax(0,1fr)]">
      <span className="text-muted-foreground">{time}</span>
      <AgentPortrait agent={key} className="size-8" />
      <span className="text-heading">{names.agent(key)}</span>
      <span className="col-start-3 sm:col-start-4">
        {skills
          .map(({ name, count }) =>
            count > 1 ? t('rotation.times', { name, count }) : name
          )
          .join(', ')}
      </span>
    </li>
  )
}

function Chart({
  report: { durationMs, sliceMs, slices, stuns, agents, visits },
  part,
}: {
  report: SimulationReport
  part: FightPart
}) {
  const { t } = useTranslation('page_simulate')
  const formats = useFormats()
  const peak = Math.max(...slices)
  const interval = (i: number) =>
    t('rotation.between', {
      from: clock(i * sliceMs),
      to: clock((i + 1) * sliceMs),
    })
  const position = (ms: number) => `${(100 * ms) / durationMs}%`
  const at = (atMs: number, endMs: number): CSSProperties => ({
    left: position(atMs),
    width: position(endMs - atMs),
  })
  const marks = Array.from(
    { length: Math.ceil(durationMs / 30000) },
    (_, i) => i * 30000
  )
  const scale = t('rotation.scale', { count: sliceMs / 1000 })
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm">
        <span className="text-muted-foreground">{scale}</span>
        <span>
          {t('rotation.peak', {
            damage: formats.damage(peak),
            time: interval(slices.indexOf(peak)),
          })}
        </span>
      </div>
      <div
        role="img"
        aria-label={t('rotation.chart')}
        className="flex gap-3 text-[.8125rem] text-muted-foreground"
      >
        <div className="flex shrink-0 flex-col gap-1 pt-[6.25rem]">
          {agents.map(({ key }) => (
            <AgentPortrait key={key} agent={key} className="size-7" />
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          <div className="absolute inset-x-0 top-0 bottom-6 overflow-hidden">
            {stuns.map(({ atMs, endMs }) => (
              <div
                key={atMs}
                className="absolute inset-y-0 bg-accent"
                style={at(atMs, endMs)}
              >
                <span className="absolute left-1/2 -translate-x-1/2">
                  {t('rotation.stunBand')}
                </span>
              </div>
            ))}
            <div
              className="absolute inset-y-0 border-primary border-x bg-primary/10"
              style={at(part.atMs, part.endMs)}
            />
          </div>
          <div className="relative flex h-24 items-end gap-px border-b pt-6">
            {slices.map((damage, i) => (
              <div
                // biome-ignore lint/suspicious/noArrayIndexKey: slices are positions in time
                key={i}
                title={t('rotation.slice', {
                  time: interval(i),
                  damage: formats.damage(damage),
                })}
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
          <div className="relative mt-1 flex flex-col gap-1">
            {agents.map(({ key }) => (
              <div key={key} className="relative h-7 border-b">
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
                          ...at(visit.atMs, visit.endMs),
                          background: `var(--${getCharacterMeta(key).attribute})`,
                        }}
                      />
                    )
                )}
              </div>
            ))}
          </div>
          <div className="relative mt-1 h-5">
            {marks.map((ms, i) => (
              <span
                key={ms}
                className={cn(
                  'absolute',
                  i > 0 && '-translate-x-1/2',
                  marks.length > 4 && i % 2 === 1 && 'hidden sm:inline'
                )}
                style={{ left: position(ms) }}
              >
                {clock(ms)}
              </span>
            ))}
            <span className="absolute right-0">{clock(durationMs)}</span>
          </div>
        </div>
      </div>
      <details className="group text-sm">
        <summary className="flex min-h-11 w-fit cursor-pointer items-center gap-1.5 rounded-sm text-primary hover:underline md:min-h-8">
          {t('rotation.values')}
          <ChevronDownIcon
            aria-hidden
            className="size-4 group-open:rotate-180"
          />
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
              {slices.map((value, i) => (
                <tr key={interval(i)}>
                  <th
                    scope="row"
                    className="py-1 font-normal text-muted-foreground"
                  >
                    {interval(i)}
                  </th>
                  <td className="text-right">{formats.damage(value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}
