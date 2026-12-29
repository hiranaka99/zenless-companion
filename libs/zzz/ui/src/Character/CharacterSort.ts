import type { SortConfigs } from '@zenless-companion/common/util'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { ZzzDatabase } from '@zenless-companion/zzz/db'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'

const characterSortKeys = ['level', 'rarity', 'name'] as const
export type CharacterSortKey = (typeof characterSortKeys)[number]

// sortFunction subtracts numeric values in the opposite order to strings.
const rarityRank = { A: 1, S: 0 }

export function characterSortConfigs(
  database: ZzzDatabase,
  nameOrder: Record<CharacterKey, number>
): SortConfigs<CharacterSortKey, CharacterKey> {
  return {
    name: (ck) => nameOrder[ck],
    level: (ck) => {
      const char = database.chars.get(ck)
      return char ? char.level * (char.promotion + 1) : 0
    },
    rarity: (ck) => rarityRank[getCharacterMeta(ck).rarity],
  }
}

export const characterSortMap: Record<CharacterSortKey, CharacterSortKey[]> = {
  name: ['name'],
  level: ['level', 'rarity', 'name'],
  rarity: ['rarity', 'level', 'name'],
}
