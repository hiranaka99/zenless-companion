import type {
  Marker,
  ReactionKind,
  SimulationReport,
} from '@zenless-companion/zzz/simulation'
import { type SkillGroup, skillGroup } from './skills'

export type Reaction = Extract<Marker, { type: 'reaction' }>
/** A skill, with the kind that it is filtered by */
export type SkillUse = Extract<Marker, { type: 'skill' }> & {
  group: SkillGroup
}

const reactionKinds: readonly ReactionKind[] = [
  'disorder',
  'polarityDisorder',
  'vortex',
  'assault',
  'shatter',
  'frostburnBreak',
]

/** The Anomalies on the enemy, with all periods of one attribute together */
export function anomalyRows({
  anomalies,
}: Pick<SimulationReport, 'anomalies'>) {
  const attributes = [...new Set(anomalies.map((a) => a.attribute))]
  return attributes.map((attribute) => ({
    attribute,
    periods: anomalies.filter((a) => a.attribute === attribute),
  }))
}

/** The kinds of reactions that happened, each with all of its moments */
export function reactionRows({ markers }: Pick<SimulationReport, 'markers'>) {
  return reactionKinds.flatMap((kind) => {
    const found = markers.filter(
      (m): m is Reaction => m.type === 'reaction' && m.kind === kind
    )
    return found.length ? [{ kind, markers: found }] : []
  })
}

export const skillUses = ({ markers }: Pick<SimulationReport, 'markers'>) =>
  markers.flatMap((marker): SkillUse[] => {
    const group = marker.type === 'skill' && skillGroup(marker.move)
    return group ? [{ ...marker, group }] : []
  })

/** The closest marker, if one is at most this far away */
export function nearest<T extends { atMs: number }>(
  markers: readonly T[],
  ms: number,
  withinMs: number
): T | undefined {
  const distance = ({ atMs }: T) => Math.abs(atMs - ms)
  return markers
    .filter((marker) => distance(marker) <= withinMs)
    .sort((a, b) => distance(a) - distance(b))[0]
}
