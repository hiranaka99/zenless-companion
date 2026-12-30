import {
  type CharacterKey,
  type DiscMainStatKey,
  type DiscSetKey,
  type DiscSlotKey,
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
