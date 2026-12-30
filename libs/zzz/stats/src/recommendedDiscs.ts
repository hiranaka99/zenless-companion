import {
  type CharacterKey,
  type DiscMainStatKey,
  type DiscSetKey,
  type DiscSlotKey,
  type DiscSubStatKey,
  discSlotToMainStatKeys,
} from '@zenless-companion/zzz/consts'
import recommendations from './recommendedDiscs_gen.json'

/**
 * The disc sets and main stats the game itself names for an Agent, unranked.
 * A list is empty when the game names none.
 */
export type RecommendedDiscs = {
  sets: DiscSetKey[]
  slot4: DiscMainStatKey[]
  slot5: DiscMainStatKey[]
  slot6: DiscMainStatKey[]
}

export function getRecommendedDiscs(key: CharacterKey): RecommendedDiscs {
  return (recommendations as Record<CharacterKey, RecommendedDiscs>)[key]
}

export function recommendedMainStats(
  picks: RecommendedDiscs,
  slot: DiscSlotKey
) {
  const fixed = slot === '1' || slot === '2' || slot === '3'
  return {
    fixed,
    stats: fixed ? discSlotToMainStatKeys[slot] : picks[`slot${slot}`],
  }
}

export type DiscGuide = RecommendedDiscs & { useful?: DiscSubStatKey[] }

export function getDiscGuide(
  agent: CharacterKey,
  changes?: Partial<DiscGuide>
): DiscGuide {
  return { ...getRecommendedDiscs(agent), ...changes }
}

// Untouched fields should keep following game updates. The order of picks
// doesn't matter, but choosing substats manually always replaces trial rolls.
export function guideOverrides(agent: CharacterKey, guide: DiscGuide) {
  const defaults = getRecommendedDiscs(agent)
  const changes: Partial<DiscGuide> = {}
  function differs<T>(values: T[], original: T[]) {
    return (
      values.length !== original.length ||
      values.some((key) => !original.includes(key))
    )
  }
  if (differs(guide.sets, defaults.sets)) changes.sets = guide.sets
  for (const field of ['slot4', 'slot5', 'slot6'] as const) {
    if (differs(guide[field], defaults[field])) changes[field] = guide[field]
  }
  if (guide.useful) changes.useful = guide.useful
  return changes
}
