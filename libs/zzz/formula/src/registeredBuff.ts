import type { AnyNode } from '@zenless-companion/pando/engine'
import { buffValueKey, matchesBuff } from './data/buffIndex'
import { loadedSheetBuffs } from './data/runtime'
import { type EntryType, givenName, isSameTag, type Tag } from './data/util'

const displayIgnored = ['et', 'sheet', 'name', 'src', 'dst', 'preset']

/**
 * The entry type (`own`, `teamBuff`, `notOwnBuff`, `enemyDeBuff`, …) under
 * which a listed buff applies on its sheet, if the sheet is loaded.
 */
export function registeredBuffEntryType(tag: Tag): EntryType | undefined {
  const { sheet, name } = tag
  if (!sheet || !name || tag.et !== 'display') return undefined
  const displays = loadedSheetBuffs(sheet)?.byName.get(name)
  if (displays)
    for (const buff of displays)
      if (isSameTag(buff.tag, tag, displayIgnored)) return buff.entryType
  return undefined
}

/**
 * The name an entry's buff has on its sheet, given the entry a calculator
 * gathered. Undefined for what the sheet doesn't list, such as base stats.
 *
 * The listed copy of a buff has the same value, but one value can also be
 * given to several stats or damage types, so its tag has to match too. A buff
 * that is applied differently from how it is listed needs `namedEntries`.
 */
export function registeredBuffName({
  tag,
  value,
}: {
  tag: Tag
  value: AnyNode
}): string | undefined {
  const { sheet } = tag
  if (!sheet) return undefined
  const displays = loadedSheetBuffs(sheet)
    ?.byStat.get(tag.q)
    ?.get(buffValueKey(value))
  if (displays)
    for (const buff of displays)
      if (matchesBuff(buff, tag, value))
        return buff.tag.name ?? givenName(tag, value)
  return givenName(tag, value)
}
