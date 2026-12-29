import type { DiscRarityKey, DiscSetKey } from '@zenless-companion/zzz/consts'
import A from './gen/discs/cd_a'
import B from './gen/discs/cd_b'
import S from './gen/discs/cd_s'

const cases = { S, A, B }

/** The MiniDisc in its case, with the rank on it. */
export function discCase(setKey: DiscSetKey, rarity: DiscRarityKey) {
  return cases[rarity][setKey]
}
