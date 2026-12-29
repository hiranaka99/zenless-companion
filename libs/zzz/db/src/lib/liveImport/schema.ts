import { objKeyMap } from '@zenless-companion/common/util'
import {
  allDiscMainStatKeys,
  allDiscRarityKeys,
  allDiscSlotKeys,
  allDiscSubStatKeys,
  allMilestoneKeys,
  allPhaseKeys,
  allSkillKeys,
  allSpecialtyKeys,
  coreByLevel,
  discMaxLevel,
  discSlotToMainStatKeys,
  discSubstatRollData,
  milestoneMaxLevel,
  skillByLevel,
} from '@zenless-companion/zzz/consts'
import { z } from 'zod'
import { statBits } from '../../Database/DataManagers/discMatching'

// Strictly reject invalid data. The manual import schemas sanitize it instead.
// Source and synthetic fixtures: https://github.com/hiranaka99/ZZZ-Fetcher/tree/v1.9.0/contracts/live-import/v1
const text = z.string().regex(/\S/)
const key = z.string().regex(/^\S(.*\S)?$/)
const location = z.union([z.literal(''), key])
const seq = z.int().positive()
const verified = z
  .strictObject({
    status: z.literal('verified'),
    id: z.string().regex(/^[^:\s][^:]*:[1-9][0-9]*$/),
    region: text,
    uid: seq.max(4294967295),
  })
  .refine((a) => a.id === `${a.region}:${a.uid}`)

const flag = z.boolean().optional()
export const liveDisc = z
  .strictObject({
    id: z.string().regex(/^disc:[1-9][0-9]*$/),
    setKey: key,
    slotKey: z.enum(allDiscSlotKeys),
    level: z.int().nonnegative(),
    rarity: z.enum(allDiscRarityKeys),
    mainStatKey: z.enum(allDiscMainStatKeys),
    location,
    substats: z
      .array(
        z.strictObject({
          key: z.enum(allDiscSubStatKeys),
          upgrades: seq.max(6),
        })
      )
      .min(1)
      .max(4),
    lock: flag,
    trash: flag,
  })
  .refine(({ level, rarity, slotKey, mainStatKey, substats }) => {
    const rolls = discSubstatRollData[rarity]
    const added = Math.floor(level / 3)
    const low = rolls.low + added
    const max = substats.length < 4 ? 1 : rolls.numUpgrades + 1
    let mask = 0
    let total = 0
    for (const { key, upgrades } of substats) {
      const bit = statBits[key]
      if (mask & bit || key === mainStatKey || upgrades > max) return false
      mask |= bit
      total += upgrades
    }
    return (
      level <= discMaxLevel[rarity] &&
      discSlotToMainStatKeys[slotKey].includes(mainStatKey) &&
      substats.length >= Math.min(low, 4) &&
      total >= low &&
      total <= rolls.high + added
    )
  })

const level = seq.max(60)
const milestone = z.literal(allMilestoneKeys)
function matchesLevel(level: number, rank: number) {
  return (
    level >= (milestoneMaxLevel[rank - 1] ?? 1) &&
    level <= milestoneMaxLevel[rank]
  )
}
export const liveWengine = z
  .strictObject({
    id: z.string().regex(/^wengine:[1-9][0-9]*$/),
    key,
    level,
    modification: milestone,
    phase: z.literal(allPhaseKeys),
    location,
    lock: flag,
  })
  .refine((w) => matchesLevel(w.level, w.modification))
const skill = seq.max(12)
const rank = z.int().min(0).max(6)
export const liveAgent = z
  .strictObject({
    id: key,
    key,
    specialty: z.enum(allSpecialtyKeys),
    level,
    promotion: milestone,
    mindscape: rank,
    core: rank,
    ...objKeyMap(allSkillKeys, () => skill),
    potential: rank.optional(),
  })
  .refine(
    (a) =>
      a.id === a.key &&
      matchesLevel(a.level, a.promotion) &&
      a.core <= coreByLevel(a.level) &&
      allSkillKeys.every((key) => a[key] <= skillByLevel(a.level))
  )

export type LiveDisc = z.infer<typeof liveDisc>
export type LiveWengine = z.infer<typeof liveWengine>
type LiveAgent = z.infer<typeof liveAgent>
type LiveItems = {
  discs: LiveDisc[]
  wengines: LiveWengine[]
  agents: LiveAgent[]
}

export function uniqueEquipment({
  discs,
  wengines,
}: Pick<LiveItems, 'discs' | 'wengines'>) {
  const occupied = new Set<string>()
  for (const { location, slotKey } of discs) {
    if (!location) continue
    const slot = `${location}:${slotKey}`
    if (occupied.has(slot)) return false
    occupied.add(slot)
  }
  occupied.clear()
  for (const { location } of wengines) {
    if (!location) continue
    if (occupied.has(location)) return false
    occupied.add(location)
  }
  return true
}
function validInventory(snapshot: LiveItems) {
  const agents = new Set<string>()
  for (const { key } of snapshot.agents) {
    if (agents.has(key)) return false
    agents.add(key)
  }
  const ids = new Set<string>()
  // Disc and W-Engine IDs have distinct, required prefixes.
  for (const items of [snapshot.discs, snapshot.wengines]) {
    for (const { id, location } of items) {
      if (ids.has(id) || (location && !agents.has(location))) return false
      ids.add(id)
    }
  }
  return uniqueEquipment(snapshot)
}

export const liveSnapshot = z
  .strictObject({
    protocolVersion: z.literal(1),
    runId: text,
    captureSession: seq,
    seq,
    account: verified,
    type: z.literal('snapshot'),
    discs: z.array(liveDisc),
    wengines: z.array(liveWengine),
    agents: z.array(liveAgent),
  })
  .refine(validInventory)
export type LiveSnapshot = z.infer<typeof liveSnapshot>
