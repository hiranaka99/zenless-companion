import { Button } from '@zenless-companion/zzz/kit/button'
import type { SimulationReport, Visit } from '@zenless-companion/zzz/simulation'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AgentPortrait } from '../AgentPortrait'
import { useNames } from '../useNames'
import { FightChart } from './FightChart'
import { fightParts } from './fightParts'
import { clock, visitTime } from './format'
import { Options } from './Options'
import { type MoveNames, useMoveNames } from './useMoveNames'

/** The whole fight as a chart, and what everyone does in one part of it. */
export function Timeline({
  report,
  inputs,
}: {
  report: SimulationReport
  /** The builds and settings behind it, as JSON */
  inputs: string
}) {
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
      <FightChart report={report} inputs={inputs} part={part} />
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
