import { indexFormulas } from '@zenless-companion/game-opt/engine'
import type {
  RawTagMapKeys,
  TagMapSubsetValues,
} from '@zenless-companion/pando/engine'
import {
  allBangbooKeys,
  allCharacterKeys,
  allDiscSetKeys,
  allWengineKeys,
  type BangbooKey,
  type CharacterKey,
  type DiscSetKey,
  isBangbooKey,
  isDiscSetKey,
  isWengineKey,
  type WengineKey,
} from '@zenless-companion/zzz/consts'
import { sheetLoader, teamSheetLoader } from '../sheetLoader'
import { indexBuffs } from './buffIndex'
import common from './common'
import { compileKeys } from './compile'
import {
  isMember,
  type Sheet,
  type TagMapNodeEntries,
  type TagMapNodeEntry,
} from './util'

type Catalog = {
  keys: RawTagMapKeys
  values: TagMapSubsetValues<TagMapNodeEntry['value']>
}
let current: Catalog | undefined
// Match the generator's character / disc / W-Engine / Bangboo / common order,
// even when two different sheets contribute to the very same wildcard tag.
const discStart = allCharacterKeys.length
const engineStart = discStart + allDiscSetKeys.length
const bangbooStart = engineStart + allWengineKeys.length
const commonIndex = bangbooStart + allBangbooKeys.length
const pending = new Map<number, TagMapNodeEntries>([[commonIndex, common]])
const rank = new WeakMap<object, number>()

const characters = sheetLoader<CharacterKey, TagMapNodeEntries>(
  (key) => import(`./char/sheets/${key}.ts`),
  (key, sheet) => pending.set(allCharacterKeys.indexOf(key), sheet)
)
const discs = sheetLoader<DiscSetKey, TagMapNodeEntries>(
  (key) => import(`./disc/sheets/${key}.ts`),
  (key, sheet) => pending.set(discStart + allDiscSetKeys.indexOf(key), sheet)
)
const engines = sheetLoader<WengineKey, TagMapNodeEntries>(
  (key) => import(`./wengine/sheets/${key}.ts`),
  (key, sheet) => pending.set(engineStart + allWengineKeys.indexOf(key), sheet)
)
const bangboos = sheetLoader<BangbooKey, TagMapNodeEntries>(
  (key) => import(`./bangboo/sheets/${key}.ts`),
  (key, sheet) => pending.set(bangbooStart + allBangbooKeys.indexOf(key), sheet)
)

export const loadFormulaSheets = teamSheetLoader(
  characters.request,
  engines.request,
  bangboos.request,
  undefined,
  discs.request
)

/** Clear loaded runtime sheets between non-isolated test files while keeping the module cache warm. */
export function resetFormulaSheets() {
  buffs.clear()
  characters.reset()
  discs.reset()
  engines.reset()
  bangboos.reset()
  current = undefined
  pending.clear()
  pending.set(commonIndex, common)
}

/** The entries of the module a sheet is on, if it is loaded. */
export function loadedSheetEntries(
  sheet: Sheet
): TagMapNodeEntries | undefined {
  if (isDiscSetKey(sheet)) return discs.sheets[sheet]
  if (isMember(sheet)) return characters.sheets[sheet]
  if (isWengineKey(sheet)) return engines.sheets[sheet]
  if (isBangbooKey(sheet)) return bangboos.sheets[sheet]
  return common
}

const buffs = new Map<Sheet, ReturnType<typeof indexBuffs>>()

export function loadedSheetBuffs(
  sheet: Sheet
): ReturnType<typeof indexBuffs> | undefined {
  const cached = buffs.get(sheet)
  if (cached) return cached
  const entries = loadedSheetEntries(sheet)
  if (!entries) return undefined
  const index = indexBuffs(sheet, entries)
  buffs.set(sheet, index)
  return index
}

// Published keys and values belong together and remain immutable for live calculators.
export function compiledSheets(): Catalog {
  if (current && !pending.size) return current
  const keys = compileKeys(current?.keys)
  const entries: TagMapNodeEntries = []
  for (const [index, sheet] of [...pending].sort(([a], [b]) => a - b)) {
    for (const entry of sheet) {
      rank.set(entry, index)
      entries.push(entry)
    }
  }
  const values = indexFormulas(
    keys,
    entries,
    current?.values,
    (a, b) => rank.get(a)! - rank.get(b)!
  )
  pending.clear()
  return (current = { keys, values })
}
