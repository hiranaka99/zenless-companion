import {
  type CharacterKey,
  isDiscSetKey,
  isWengineKey,
} from '@zenless-companion/zzz/consts'
import type { SimulationReport } from '@zenless-companion/zzz/simulation'
import { anomalyRows, reactionRows, type SkillUse } from './markers'
import { type SkillGroup, skillGroups } from './skills'

type Effect = SimulationReport['effects'][number]

/** Where an effect comes from */
export const sources = ['agents', 'wengines', 'discs'] as const
export type Source = (typeof sources)[number]
export const sourceOf = ({ sheet }: Pick<Effect, 'sheet'>): Source =>
  isWengineKey(sheet) ? 'wengines' : isDiscSetKey(sheet) ? 'discs' : 'agents'

/** Something that players can show or hide in the chart */
export type Layer = SkillGroup | Source | 'enemy' | CharacterKey

/** These happen so often that they would cover the others. */
export const hiddenAtFirst: readonly Layer[] = [
  'special',
  'assist',
  'dodge',
  'basic',
]

export type Filters = {
  hidden: readonly Layer[]
  onChange: (hidden: readonly Layer[]) => void
}

/** The kinds of skills that were used */
export const usedGroups = (uses: readonly Pick<SkillUse, 'group'>[]) =>
  skillGroups.filter((group) => uses.some((use) => use.group === group))

/** What the list of effects can be filtered by, as far as it makes a difference */
export function effectLayers(
  report: Pick<SimulationReport, 'agents' | 'effects' | 'anomalies' | 'markers'>
) {
  const { agents, effects } = report
  const hasEnemy = anomalyRows(report).length || reactionRows(report).length
  const on: Layer[] = [
    ...(hasEnemy ? (['enemy'] as const) : []),
    ...agents
      .map(({ key }) => key)
      .filter((key) => effects.some(({ actor }) => actor === key)),
  ]
  const from = sources.filter((source) =>
    effects.some((effect) => sourceOf(effect) === source)
  )
  return {
    on: on.length > 1 ? on : [],
    from: from.length > 1 ? from : [],
  }
}
