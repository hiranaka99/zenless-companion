import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { ZzzDatabase } from '@zenless-companion/zzz/db'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'

export const characterSortKeys = ['level', 'rarity', 'name'] as const
export type CharacterSortKey = (typeof characterSortKeys)[number]

const rarityRank = { S: 0, A: 1 }

/**
 * Agents that are equal in what they are sorted by are always S-Rank first,
 * then by level and name. The direction doesn't change that.
 */
export function compareCharacters(
  database: ZzzDatabase,
  nameOrder: Record<CharacterKey, number>,
  { sortType, ascending }: { sortType: CharacterSortKey; ascending: boolean }
) {
  const level = (key: CharacterKey) => {
    const character = database.chars.get(key)
    return character ? character.level * (character.promotion + 1) : 0
  }
  const compare = {
    level: (a: CharacterKey, b: CharacterKey) => level(a) - level(b),
    // Ascending has S-Rank first.
    rarity: (a: CharacterKey, b: CharacterKey) =>
      rarityRank[getCharacterMeta(a).rarity] -
      rarityRank[getCharacterMeta(b).rarity],
    name: (a: CharacterKey, b: CharacterKey) => nameOrder[a] - nameOrder[b],
  }
  return (a: CharacterKey, b: CharacterKey) =>
    (ascending ? 1 : -1) * compare[sortType](a, b) ||
    compare.rarity(a, b) ||
    compare.level(b, a) ||
    compare.name(a, b)
}
