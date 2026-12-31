import type { AttributeKey, CharacterKey } from '@zenless-companion/zzz/consts'
import {
  anomalyDmgAttribute,
  type CombatHit,
  enemyAnomalies,
  type HitResult,
  type RotationResult,
} from '@zenless-companion/zzz/formula'
import type { Move } from './report.js'

/** Damage that an Anomaly deals at once, or by meeting another one */
export type ReactionKind =
  | 'disorder'
  | 'polarityDisorder'
  | 'vortex'
  | 'assault'
  | 'shatter'
  | 'frostburnBreak'

/** Something that happens at one moment of the fight */
export type Marker = {
  atMs: number
  /** Who gets the credit for the damage */
  actor: CharacterKey
  damage: number
} & (
  | { type: 'reaction'; kind: ReactionKind; attribute: AttributeKey }
  | {
      type: 'skill'
      move: Move
      /**
       * Uses in a row without anything else in between. The free part of a skill,
       * such as Yanagi's downward attack, isn't a use of its own. Each hit of a
       * Basic Attack is one
       */
      count: number
    }
)

type ReactionMarker = Extract<Marker, { type: 'reaction' }>
type SkillMarker = Extract<Marker, { type: 'skill' }>

/**
 * Anomalies that deal their damage at once. The others tick with the same row,
 * except Windswept, which `anomalies` of the report already shows.
 */
const atOnce: Partial<Record<string, ReactionKind>> = {
  physical: 'assault',
  // Also Miyabi's Frost, whose damage is Ice
  ice: 'shatter',
}

function reactionOf(
  { formula: { name }, settings = [] }: CombatHit,
  { attribute }: HitResult
): Pick<ReactionMarker, 'kind' | 'attribute'> | undefined {
  const setting = (condition: string) =>
    settings.find((s) => s.condition === condition)?.value
  const as = (kind: ReactionKind | undefined) =>
    kind && { kind, attribute: attribute as AttributeKey }
  if (name.startsWith('vortexDmgInst_')) return as('vortex')
  // Yanagi's Polarity Disorder is the usual row with a setting of hers.
  if (name.startsWith('disorderDmgInst_'))
    return as(setting('polarityDisorder') ? 'polarityDisorder' : 'disorder')
  if (name === 'core_frostburnBreak_dmg') return as('frostburnBreak')
  if (name === 'anomalyDmgInst') return as(atOnce[attribute ?? ''])
  if (name !== 'polarityDisorder_dmg') return undefined
  // Nangong Yu's row has no attribute. It takes that of the enemy's Anomaly.
  const anomaly = enemyAnomalies[(setting('enemyAnomaly') ?? 0) - 1]
  return (
    anomaly && {
      kind: 'polarityDisorder',
      attribute: anomalyDmgAttribute(anomaly),
    }
  )
}

/** The moments of a fight that the timeline marks, in order */
export function fightMarkers(
  { ledger, origins }: Pick<RotationResult, 'ledger' | 'origins'>,
  moveOf: (id: string) => Move
): Marker[] {
  const markers: Marker[] = []
  /** By played step, since hits can land long after their action */
  const skills = new Map<number, SkillMarker>()
  let run: SkillMarker | undefined
  let runOf: string | undefined
  let isPaid = false
  for (const [i, { event, hit }] of ledger.entries()) {
    const { atMs } = event
    const origin = origins[i]
    if (event.type === 'action') {
      const { actor, key, kind, costs = {} } = event
      const move = moveOf(key)
      // Some skills are recorded in parts, of which only one costs something.
      const hasParts = kind === 'ult' || kind === 'exSpecial'
      const pays = !hasParts || Object.keys(costs).length > 0
      const skill = hasParts
        ? `${actor}.${kind}`
        : `${actor}.${kind}.${move.row?.replace(/_\d+$/, '') ?? key}`
      if (!run || runOf !== skill) {
        run = { type: 'skill', atMs, actor, move, count: 1, damage: 0 }
        runOf = skill
        markers.push(run)
        isPaid = pays
      } else if (pays) {
        if (isPaid) run.count++
        isPaid = true
      }
      if (origin !== undefined) skills.set(origin, run)
    } else if (event.type === 'hit' && hit) {
      const { damage } = hit
      const reaction = reactionOf(event, hit)
      if (reaction) {
        const actor = event.creditTo ?? event.owner
        markers.push({ type: 'reaction', ...reaction, atMs, actor, damage })
      } else if (origin !== undefined && !event.automatic) {
        const skill = skills.get(origin)
        if (skill) skill.damage += damage
      }
    }
  }
  return markers
}
