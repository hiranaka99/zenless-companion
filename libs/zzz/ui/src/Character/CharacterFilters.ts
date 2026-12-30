import { handleMultiSelect, objKeyMap } from '@zenless-companion/common/util'
import {
  type AttributeKey,
  allAttributeKeys,
  allCharacterKeys,
  allCharacterRarityKeys,
  allSpecialtyKeys,
  type CharacterKey,
  type CharacterRarityKey,
  type SpecialtyKey,
} from '@zenless-companion/zzz/consts'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import { type RefObject, useCallback, useDeferredValue, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { ActiveFilterChip } from '../Components/CommandBar'
import { type CharacterSortKey, compareCharacters } from './CharacterSort'
import { useCharacterNames } from './CharacterTrans'

type CharacterFilters = {
  specialtyType: SpecialtyKey[]
  attribute: AttributeKey[]
  rarity?: CharacterRarityKey[]
}

function normalizeName(value: string) {
  return value.toLowerCase().replace(/[\s\p{P}]/gu, '')
}
const searchKeys = objKeyMap(allCharacterKeys, (key) => normalizeName(key))

export function useCharacterQuery(
  candidates: readonly CharacterKey[],
  preferences: CharacterFilters & {
    sortType: CharacterSortKey
    ascending: boolean
  },
  search: string
) {
  const { database } = useDatabaseContext()
  const { names, nameOrder } = useCharacterNames()
  const searchNames = useMemo(
    () => objKeyMap(allCharacterKeys, (key) => normalizeName(names[key])),
    [names]
  )
  const deferredSearch = useDeferredValue(search)
  const matchesName = useCallback(
    (key: CharacterKey, search: string) => {
      const query = normalizeName(search)
      return (
        !query ||
        searchNames[key].includes(query) ||
        searchKeys[key].includes(query)
      )
    },
    [searchNames]
  )
  const results = useMemo(() => {
    const results = filterCharacters(candidates, preferences, (key) =>
      matchesName(key, deferredSearch)
    )
    results.matches.sort(compareCharacters(database, nameOrder, preferences))
    return { ...results, names }
  }, [
    candidates,
    preferences,
    deferredSearch,
    database,
    names,
    nameOrder,
    matchesName,
  ])
  return {
    ...results,
    /** For the search as typed, which the matches can be behind. */
    matchesSearch: (key: CharacterKey) => matchesName(key, search),
  }
}

/** Each option counts candidates matching the search and all other groups. */
function filterCharacters(
  candidates: readonly CharacterKey[],
  { specialtyType, attribute, rarity }: CharacterFilters,
  matchesName: (key: CharacterKey) => boolean
) {
  const matches: CharacterKey[] = []
  const charSpecialtyTotals = objKeyMap(allSpecialtyKeys, () => 0)
  const attributeTotals = objKeyMap(allAttributeKeys, () => 0)
  const rarityTotals = objKeyMap(allCharacterRarityKeys, () => 0)
  for (const key of candidates) {
    if (!matchesName(key)) continue
    const stats = getCharacterMeta(key)
    const specialtyMatches = specialtyType.includes(stats.specialty)
    const attributeMatches = attribute.includes(stats.attribute)
    const rankMatches = !rarity || rarity.includes(stats.rarity)
    if (attributeMatches && rankMatches) charSpecialtyTotals[stats.specialty]++
    if (specialtyMatches && rankMatches) attributeTotals[stats.attribute]++
    if (specialtyMatches && attributeMatches) {
      rarityTotals[stats.rarity]++
      if (rankMatches) matches.push(key)
    }
  }
  return { matches, charSpecialtyTotals, attributeTotals, rarityTotals }
}

const toggleSpecialty = handleMultiSelect([...allSpecialtyKeys])
const toggleAttribute = handleMultiSelect([...allAttributeKeys])
const toggleRank = handleMultiSelect([...allCharacterRarityKeys])

export function useCharacterFilterChips(
  { specialtyType, attribute, rarity }: CharacterFilters,
  setFilters: (changes: Partial<CharacterFilters>) => void,
  searchInput: RefObject<HTMLInputElement | null>
) {
  const { t } = useTranslation(['page_characters', 'page_wengine', 'sheet'])
  const chips: ActiveFilterChip[] = []
  function add(key: string, label: string, remove: () => void) {
    chips.push({
      key,
      label,
      removeLabel: t('page_wengine:inventory.removeFilter', { label }),
      onDelete: () => {
        remove()
        searchInput.current?.focus()
      },
    })
  }
  if (specialtyType.length !== allSpecialtyKeys.length)
    for (const key of specialtyType)
      add(key, t(`page_wengine:specialty.${key}`), () =>
        setFilters({ specialtyType: toggleSpecialty(specialtyType, key) })
      )
  if (attribute.length !== allAttributeKeys.length)
    for (const key of attribute)
      add(key, t(`sheet:attributes.${key}`), () =>
        setFilters({ attribute: toggleAttribute(attribute, key) })
      )
  if (rarity && rarity.length !== allCharacterRarityKeys.length)
    for (const key of rarity)
      add(key, t('filter.rankName', { rank: key }), () =>
        setFilters({ rarity: toggleRank(rarity, key) })
      )
  return chips
}
