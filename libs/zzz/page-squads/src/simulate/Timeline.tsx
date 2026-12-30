import {
  ToggleGroup,
  ToggleGroupItem,
} from '@zenless-companion/zzz/kit/toggle-group'
import type { SimulationReport, Visit } from '@zenless-companion/zzz/simulation'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import { cn } from 'cn'
import { type CSSProperties, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AgentPortrait } from '../AgentPortrait'
import { useNames } from '../useNames'
import { type FightPart, fightParts } from './fightParts'
import { clock } from './format'
import { type MoveNames, useMoveNames } from './useMoveNames'

/** The whole fight as a chart, and what everyone does in one part of it. */
export function Timeline({ report }: { report: SimulationReport }) {
  const { t } = useTranslation('page_simulate')
  const [chosen, setChosen] = useState(0)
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
      <ToggleGroup
        type="single"
        variant="outline"
        spacing={2}
        aria-label={t('rotation.part')}
        className="w-full flex-wrap"
        value={`${index}`}
        onValueChange={(value) => value && setChosen(Number(value))}
      >
        {parts.map(({ atMs, endMs, stunned }, i) => (
          <ToggleGroupItem key={atMs} value={`${i}`} className="h-11 md:h-9">
            {t(stunned ? 'rotation.stun' : 'rotation.between', {
              from: clock(atMs),
              to: clock(endMs),
            })}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <ol className="divide-y border-y text-sm">
        {visits.map((visit) => (
          <VisitRow key={visit.atMs} visit={visit} moveName={moveName} />
        ))}
      </ol>
    </div>
  )
}

function VisitRow({
  visit: { key, atMs, moves },
  moveName,
}: {
  visit: Visit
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
    <li className="grid grid-cols-[2.5rem_2rem_minmax(0,1fr)] items-center gap-x-3 py-2 sm:grid-cols-[2.5rem_2rem_8rem_minmax(0,1fr)]">
      <span className="text-muted-foreground">{clock(atMs)}</span>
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

const markEveryMs = 30000
function Chart({
  report: { durationMs, slices, stuns, agents, visits },
  part,
}: {
  report: SimulationReport
  part: FightPart
}) {
  const { t } = useTranslation('page_simulate')
  const most = Math.max(...slices, 1)
  const at = (atMs: number, endMs: number): CSSProperties => ({
    left: `${(100 * atMs) / durationMs}%`,
    width: `${(100 * (endMs - atMs)) / durationMs}%`,
  })
  const marks = Array.from(
    { length: Math.ceil(durationMs / markEveryMs) },
    (_, i) => i * markEveryMs
  )
  return (
    // The list below has the same as text.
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
      <div className="min-w-0 flex-1 overflow-x-auto">
        <div
          className="relative"
          // Enough for the short visits. On a phone, long fights scroll.
          style={{ minWidth: `${(0.3 * durationMs) / 1000}rem` }}
        >
          {stuns.map(({ atMs, endMs }) => (
            <div
              key={atMs}
              className="absolute inset-y-0 bg-accent/60"
              style={at(atMs, endMs)}
            >
              <span className="px-1.5">{t('rotation.stunBand')}</span>
            </div>
          ))}
          <div className="relative flex h-24 items-end gap-px pt-6">
            {slices.map((damage, i) => (
              <div
                // biome-ignore lint/suspicious/noArrayIndexKey: slices are positions in time
                key={i}
                className="flex-1 rounded-t-[1px] bg-foreground/60"
                style={{ height: `${(100 * damage) / most}%` }}
              />
            ))}
          </div>
          <div className="relative mt-1 flex flex-col gap-1">
            {agents.map(({ key }) => (
              <div key={key} className="relative h-7 border-b">
                {visits.map(
                  (visit) =>
                    visit.key === key && (
                      <div
                        key={visit.atMs}
                        className={cn(
                          'absolute inset-y-1 rounded-[2px] border-background border-r transition-opacity duration-200 motion-reduce:transition-none',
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
            {marks.map((ms) => (
              <span key={ms} className="absolute" style={at(ms, ms)}>
                {clock(ms)}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
