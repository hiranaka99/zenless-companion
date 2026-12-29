import {
  zodArray,
  zodBoolean,
  zodBoundedNumber,
  zodEnumWithDefault,
} from '@zenless-companion/common/database'
import {
  allDiscMainStatKeys,
  allDiscRarityKeys,
  allDiscSetKeys,
  allDiscSlotKeys,
  allDiscSubStatKeys,
  allLocationKeys,
  discMaxLevel,
  discSlotToMainStatKeys,
  discSubstatRollData,
  statKeyTextMap,
} from '@zenless-companion/zzz/consts'
import { z } from 'zod'
import { boundedNumber, isRecord, isTimestamp } from './record'

export const substatSchema = z.object({
  key: zodEnumWithDefault([...allDiscSubStatKeys, ''] as const, ''),
  upgrades: zodBoundedNumber(0, 6, 0),
})

const substatValidationSchema = z.object({
  key: z.string(),
  upgrades: z.number().default(0),
})

export const discSchema = z.object({
  setKey: zodEnumWithDefault(allDiscSetKeys, allDiscSetKeys[0]),
  slotKey: zodEnumWithDefault(allDiscSlotKeys, '1'),
  level: zodBoundedNumber(0, 15, 0),
  rarity: zodEnumWithDefault(allDiscRarityKeys, 'S'),
  mainStatKey: zodEnumWithDefault(allDiscMainStatKeys, allDiscMainStatKeys[0]),
  substats: zodArray(substatSchema),
  location: zodEnumWithDefault(allLocationKeys, ''),
  lock: zodBoolean(),
  trash: zodBoolean(),
  /** When the disc was added. Discs from before this was stored have none. */
  addedDate: z.number().refine(isTimestamp).optional().catch(undefined),
})

export type ISubstat = z.infer<typeof substatSchema>
export type IDisc = z.infer<typeof discSchema>

function enumParser<T extends string>(keys: readonly T[], fallback: T) {
  const allowed = new Set<unknown>(keys)
  return (value: unknown, stored: boolean) => {
    if (allowed.has(value)) return value as T
    // A nonempty unknown key may belong to a newer game version.
    if (stored && typeof value === 'string' && value.trim()) return undefined
    return fallback
  }
}

const setKey = enumParser(allDiscSetKeys, allDiscSetKeys[0])
const slotKey = enumParser(allDiscSlotKeys, '1')
const rarity = enumParser(allDiscRarityKeys, 'S')
const mainStatKey = enumParser(allDiscMainStatKeys, allDiscMainStatKeys[0])
const location = enumParser(allLocationKeys, '')
const substatKey = enumParser(allDiscSubStatKeys, '')

/** Like discSchema, sets no date on a disc that has none. */
function withAddedDate(obj: Record<string, unknown>, disc: IDisc): IDisc {
  if ('addedDate' in obj) {
    const date = obj['addedDate']
    disc.addedDate = isTimestamp(date) ? date : undefined
  }
  return disc
}

export type StoredDiscResult =
  | { disc: IDisc; repaired: false; unknown?: false }
  | { disc: IDisc; repaired: true; canonical: string; unknown?: false }
  | { disc?: never; repaired?: never; unknown: true }

/** Stored JSON must match byte for byte for optimistic equipment commits. */
export function parseStoredDisc(raw: string): StoredDiscResult | undefined {
  let obj: unknown
  try {
    obj = JSON.parse(raw)
  } catch {
    return undefined
  }
  const disc = readDisc(obj, true)
  if (disc === 'unknown') return { unknown: true }
  if (!disc) return undefined
  const canonical = JSON.stringify(disc)
  return canonical === raw
    ? { disc, repaired: false }
    : { disc, repaired: true, canonical }
}

export function validateDisc(obj: unknown): IDisc | undefined {
  const disc = readDisc(obj, false)
  return disc === 'unknown' ? undefined : disc
}

function readDisc(
  obj: unknown,
  stored: boolean
): IDisc | 'unknown' | undefined {
  if (!isRecord(obj)) return undefined
  const set = setKey(obj['setKey'], stored)
  const slot = slotKey(obj['slotKey'], stored)
  const rank = rarity(obj['rarity'], stored)
  const requested = mainStatKey(obj['mainStatKey'], stored)
  const owner = location(obj['location'], stored)
  if (
    set === undefined ||
    slot === undefined ||
    rank === undefined ||
    requested === undefined ||
    owner === undefined
  )
    return 'unknown'
  const level = boundedNumber(obj['level'], 0, discMaxLevel[rank])
  const allowed = discSlotToMainStatKeys[slot]
  const main = allowed.includes(requested) ? requested : allowed[0]
  // Preserve a mismatch between two known keys. Missing keys still repair.
  if (
    stored &&
    main !== requested &&
    slot === obj['slotKey'] &&
    requested === obj['mainStatKey']
  )
    return 'unknown'
  const lock = obj['lock'] === true
  const trash = obj['trash'] === true
  const rows = obj['substats']
  const substats: ISubstat[] = []
  let malformed = false
  let conflict = false
  if (Array.isArray(rows)) {
    for (const row of rows) {
      // A malformed element resets the whole array, but an unknown key
      // anywhere in the stored row must still protect it from a rewrite.
      if (!isRecord(row)) {
        malformed = true
        if (!stored) break
        continue
      }
      const key = substatKey(row['key'], stored)
      if (key === undefined) return 'unknown'
      if (malformed || !key) continue
      const upgrades = boundedNumber(row['upgrades'], 0, 6)
      if (!upgrades) continue
      if (key === main) conflict = true
      substats.push({ key, upgrades })
    }
  }
  if (malformed) substats.length = 0
  else if (conflict) return undefined
  const disc: IDisc = {
    setKey: set,
    rarity: rank,
    level,
    slotKey: slot,
    mainStatKey: main,
    substats,
    location: owner,
    lock,
    trash,
  }
  return withAddedDate(obj, disc)
}

const discValidationBaseSchema = z.object({
  mainStatKey: z.string(),
  rarity: zodEnumWithDefault(allDiscRarityKeys, 'S'),
  level: z.number().default(0),
  substats: z.array(substatValidationSchema).default([]),
})

export const discValidationSchema = discValidationBaseSchema.superRefine(
  (disc, ctx) => {
    const { mainStatKey, rarity, level, substats } = disc
    const { low, high } = discSubstatRollData[rarity]

    const dupSubIndex = substats.findIndex((sub) => sub.key === mainStatKey)
    if (dupSubIndex > -1) {
      ctx.addIssue({
        code: 'custom',
        path: ['substats', dupSubIndex, 'key'],
        message: `Substat at row ${dupSubIndex + 1} with ${statKeyTextMap[mainStatKey]} is the same as mainstat.`,
      })
    }

    if (substats.length >= low) {
      const totalUpgrades = substats.reduce(
        (sum, item) => sum + item.upgrades,
        0
      )
      const lowerBound = low + Math.floor(level / 3)
      const upperBound = high + Math.floor(level / 3)

      if (totalUpgrades > upperBound) {
        ctx.addIssue({
          code: 'custom',
          path: ['substats'],
          message: `${rarity}-rank disc (level ${level}) should have no more than ${upperBound} upgrades. It currently has ${totalUpgrades} upgrades.`,
        })
      } else if (totalUpgrades < lowerBound) {
        ctx.addIssue({
          code: 'custom',
          path: ['substats'],
          message: `${rarity}-rank disc (level ${level}) should have at least ${lowerBound} upgrades. It currently has ${totalUpgrades} upgrades.`,
        })
      }
    } else {
      ctx.addIssue({
        code: 'custom',
        path: ['substats'],
        message: `${rarity}-rank disc (level ${level}) should have at least ${low} ${low === 1 ? 'substat' : 'substats'}. It currently has ${substats.length} substats.`,
      })
    }

    if (substats.length < 4) {
      const substat = substats.find((sub) => sub.upgrades > 1)
      if (substat) {
        const subIndex = substats.indexOf(substat)
        ctx.addIssue({
          code: 'custom',
          path: ['substats', subIndex, 'upgrades'],
          message: `Substat ${statKeyTextMap[substat.key] ?? substat.key} has > 1 upgrade, but not all substats are unlocked.`,
        })
      }
    }
  }
)

export function validateDiscWithErrors(disc: Partial<IDisc>) {
  const validatedDisc = validateDisc(disc)
  const result = discValidationSchema.safeParse(disc)

  const errors = result.success
    ? []
    : result.error.issues.map((issue) => issue.message)

  return { validatedDisc, errors }
}
