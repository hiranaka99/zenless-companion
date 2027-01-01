import { levenshteinDistance } from '@zenless-companion/common/util'
import type { DiscRarityKey, DiscSlotKey } from '@zenless-companion/zzz/consts'
import {
  allDiscMainStatKeys,
  allDiscRarityKeys,
  allDiscSetKeys,
  allDiscSubStatKeys,
  type DiscSetKey,
  discMaxLevel,
  discSlotToMainStatKeys,
} from '@zenless-companion/zzz/consts'
import type { ISubstat } from '@zenless-companion/zzz/schema'
import { statMapEngMap } from './enStringMap'

function findSubstatKey(text: string, isPercent: boolean) {
  const keys = allDiscSubStatKeys.filter(
    (key) => key.endsWith('_') === isPercent
  )
  let best = keys[0]
  let distance = Number.POSITIVE_INFINITY
  for (const key of keys) {
    const score = levenshteinDistance(
      text.toLowerCase(),
      statMapEngMap[key].toLowerCase()
    )
    if (score < distance) {
      best = key
      distance = score
    }
  }
  // A damaged footer or set name must not become the nearest stat.
  return distance <= (text.length <= 3 ? 1 : 2) ? best : undefined
}

// Only letters and digits count. The game and the keys differ in case, as in
// "King of the Summit" and KingOfTheSummit.
const normalizeSetName = (name: string) => name.replace(/\W/g, '').toLowerCase()
const setNames = allDiscSetKeys.map((key): [DiscSetKey, string] => [
  key,
  normalizeSetName(key),
])
/**
 * The most reading errors a set name may have. It is under half the difference
 * between the two most similar names, so a name with this many errors is still
 * closer to its own set than to any other.
 */
let errorLimit: number | undefined
export function maxSetNameErrors() {
  if (errorLimit === undefined) {
    let minDistance = Number.POSITIVE_INFINITY
    for (let i = 0; i < setNames.length; i++)
      for (let j = i + 1; j < setNames.length; j++)
        minDistance = Math.min(
          minDistance,
          levenshteinDistance(setNames[i][1], setNames[j][1])
        )
    errorLimit = Math.floor((minDistance - 1) / 2)
  }
  return errorLimit
}

function findSetKey(text: string): DiscSetKey | undefined {
  const name = normalizeSetName(text)
  const exact = setNames.find(([, known]) => name === known)
  if (exact) return exact[0]
  const limit = maxSetNameErrors()
  return setNames.find(
    ([, known]) =>
      Math.abs(name.length - known.length) <= limit &&
      levenshteinDistance(name, known) <= limit
  )?.[0]
}

export function parseSetSlot(texts: string[]) {
  let setKeyStr = '',
    slotKey = ''
  for (const text of texts) {
    const match = /(.*)\[([123456])\]/.exec(text)

    if (match) {
      setKeyStr = match[1]
      slotKey = match[2]
      break
    }
  }
  // The slot counts even if the name before it wasn't read.
  if (!slotKey) return { setKey: undefined, slotKey: undefined }
  return { setKey: findSetKey(setKeyStr), slotKey: slotKey as DiscSlotKey }
}
export function parseSet(texts: string[]): DiscSetKey | undefined {
  for (const text of texts) {
    const setKey = findSetKey(text)
    if (setKey) return setKey
  }
  return undefined
}
const findRarity = (maxLvl: number) =>
  allDiscRarityKeys.find((rarity) => discMaxLevel[rarity] === maxLvl)
/** Either value is undefined if it wasn't read. Level 0 is a value. */
export function parseLvlRarity(texts: string[]): {
  level: number | undefined
  rarity: DiscRarityKey | undefined
} {
  // Both numbers as the game shows them. Stray characters around them don't matter.
  for (const text of texts) {
    const match = /L[vy].\s*([01][0-9])\/([01][0-9])/.exec(text)
    const rarity = match && findRarity(Number.parseInt(match[2]))
    if (rarity) return { level: Number.parseInt(match[1]), rarity }
  }
  // Read the two numbers separately, as either may be garbled. A number that
  // runs on into other characters is not read, as it may be a longer one.
  for (const text of texts) {
    const maxLvl = /Lv[^/]*\/\s*(\d{1,2})(?!\w)/.exec(text)
    const rarity = maxLvl ? findRarity(Number.parseInt(maxLvl[1])) : undefined
    const lvl = /Lv[^\w/]*([01]\d)(?!\s*\w)/.exec(text)
    let level = lvl ? Number.parseInt(lvl[1]) : undefined
    // A level the disc can't have was misread.
    if (level !== undefined && level > discMaxLevel[rarity ?? 'S'])
      level = undefined
    if (level !== undefined || rarity) return { level, rarity }
  }
  return { level: undefined, rarity: undefined }
}
export function parseMainStatKeys(texts: string[], slotKey?: DiscSlotKey) {
  const keys = slotKey ? discSlotToMainStatKeys[slotKey] : allDiscMainStatKeys
  if (keys.length === 1) return keys[0]
  for (const text of texts) {
    const isPercent = text.includes('%')
    const filteredKeys = keys.filter((key) => isPercent === key.endsWith('_'))
    for (const key of filteredKeys) {
      if (text.toLowerCase().includes(statMapEngMap[key].toLowerCase()))
        return key
    }
  }
  return undefined
}

export function parseSubstats(texts: string[]): ISubstat[] {
  const substats: ISubstat[] = []
  for (const text of texts) {
    // The expanded view puts two stats on a line. Consume each label,
    // upgrade marker and value together so % applies only to its own stat.
    const stat =
      /\s*([a-z]+(?:\s+[a-z]+)*)\s*(?:[+#]\s*(\d)\s*)?\d+(?:[.,]\d+)?(\s*%)?/iy
    for (let column = 0; column < 2; column++) {
      const match = stat.exec(text)
      if (!match) break
      const key = findSubstatKey(match[1].trim(), !!match[3])
      if (!key) break
      substats.push({ key, upgrades: match[2] ? Number(match[2]) + 1 : 1 })
      if (substats.length === 4) return substats
    }
  }
  return substats
}
