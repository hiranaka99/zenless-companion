import { Button } from '@zenless-companion/zzz/kit/button'
import type {
  Move,
  Period,
  SimulationReport,
  Visit,
} from '@zenless-companion/zzz/simulation'
import { useCallback, useDeferredValue, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AgentPortrait } from '../AgentPortrait'
import { useNames } from '../useNames'
import { timeScale } from './chartLayout'
import { FightChart } from './FightChart'
import { fightParts } from './fightParts'
import type { Filters } from './filters'
import { clock, visitTime } from './format'
import { SkillIcon } from './MarkerList'
import { Options } from './Options'
import { type MoveNames, useMoveNames } from './useMoveNames'
import { useWheelZoom } from './useWheelZoom'
import { isSameView, viewOf, wholeFight } from './view'
import { ZoomBar } from './ZoomBar'

/** The whole fight as a chart, and what everyone does in one part of it. */
export function Timeline({
  report,
  inputs,
  filters,
}: {
  report: SimulationReport
  filters: Filters
  /** The builds and settings behind it, as JSON */
  inputs: string
}) {
  const { t } = useTranslation('page_simulate')
  const { durationMs } = report
  const [view, setView] = useState(wholeFight(durationMs))
  // The controls follow the pointer, even if the chart takes longer.
  const shown = useDeferredValue(view)
  const [all, setAll] = useState(false)
  const preview = 8
  const moveName = useMoveNames(report.agents.map(({ key }) => key))
  const chart = useRef<HTMLDivElement>(null)
  useWheelZoom(chart, view, durationMs, setView)
  const zoomTo = useCallback(
    (part: Period) => setView(viewOf(part, durationMs)),
    [durationMs]
  )
  // Without a Stun, the only part is the whole fight.
  const found = fightParts(report)
  const parts = found.length > 1 ? found : []
  const presets = [
    wholeFight(durationMs),
    ...parts.map((part) => viewOf(part, durationMs)),
  ]
  const visits = report.visits.filter(timeScale(shown).showsPart)
  return (
    <div className="space-y-4">
      <Options
        wrap
        label={t('zoom.part')}
        value={presets.findIndex((preset) => isSameView(preset, view))}
        onChange={(i) => setView(presets[i])}
        options={[
          [0, t('zoom.whole')],
          ...parts.map(({ atMs, endMs, stunned }, i): [number, string] => [
            i + 1,
            t(stunned ? 'rotation.stun' : 'rotation.between', {
              from: clock(atMs),
              to: clock(endMs),
            }),
          ]),
        ]}
      />
      <div ref={chart} className="space-y-4">
        <ZoomBar report={report} view={view} onChange={setView} />
        <FightChart
          report={report}
          inputs={inputs}
          view={shown}
          onZoom={zoomTo}
          filters={filters}
        />
      </div>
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
  const skills: { name: string; move: Move; count: number }[] = []
  for (const move of moves) {
    const name = moveName(move)
    const last = skills.at(-1)
    if (last?.name === name) last.count++
    else skills.push({ name, move, count: 1 })
  }
  return (
    <li className="grid grid-cols-[4.5rem_2rem_minmax(0,1fr)] items-center gap-x-3 py-2 sm:grid-cols-[4.5rem_2rem_8rem_minmax(0,1fr)]">
      <span className="text-muted-foreground">{time}</span>
      <AgentPortrait agent={key} className="size-8" />
      <span className="text-heading">{names.agent(key)}</span>
      <ul className="col-start-3 flex flex-wrap gap-x-4 gap-y-1 sm:col-start-4">
        {skills.map(({ name, move, count }, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: moves are ordered by position
          <li key={i} className="flex min-w-0 items-start gap-1.5">
            <SkillIcon move={move} />
            <span className="min-w-0">
              {count > 1 ? t('rotation.times', { name, count }) : name}
            </span>
          </li>
        ))}
      </ul>
    </li>
  )
}
