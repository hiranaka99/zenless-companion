import {
  allCharacterKeys,
  allDiscMainStatKeys,
  allDiscSetKeys,
  allDiscSlotKeys,
  allDiscSubStatKeys,
  discSlotToMainStatKeys,
  discSubstatRollData,
} from '@zenless-companion/zzz/consts'
import { z } from 'zod'

// Use the same slot and roll constraints as discRolls and the disc editor.
export const maxStartingLines = Math.max(
  ...Object.values(discSubstatRollData).map(({ high }) => high)
)

const ruleSchema = z.strictObject({
  agent: z.enum(allCharacterKeys),
  name: z.string().trim().min(1),
  enabled: z.boolean(),
  future: z.boolean(),
  sets: z.array(z.enum(allDiscSetKeys)),
  slots: z.array(z.enum(allDiscSlotKeys)).min(1),
  mains: z.partialRecord(
    z.enum(allDiscSlotKeys),
    z.array(z.enum(allDiscMainStatKeys)).min(1)
  ),
  required: z.array(z.enum(allDiscSubStatKeys)),
  preferred: z.array(z.enum(allDiscSubStatKeys)),
  starting: z.number().int().min(0).max(maxStartingLines),
  chance: z.number().int().min(1).max(100).optional(),
})
export type DiscRule = z.infer<typeof ruleSchema>

export function ruleIssue(rule: DiscRule) {
  const { slots, mains, required, preferred, starting, chance } = rule
  if (!rule.name.trim()) return 'nameMissing'
  if (!slots.length) return 'slotMissing'
  if (
    chance !== undefined &&
    (!Number.isInteger(chance) || chance < 1 || chance > 100)
  )
    return 'chanceInvalid'
  const useful = [...required, ...preferred]
  if (
    required.length > maxStartingLines ||
    new Set(useful).size !== useful.length
  )
    return 'substatConflict'
  if (
    !Number.isInteger(starting) ||
    starting < 0 ||
    starting > Math.min(useful.length, maxStartingLines)
  )
    return 'startingInvalid'
  if (
    !rule.sets.length &&
    slots.length === allDiscSlotKeys.length &&
    !Object.keys(mains).length &&
    !required.length &&
    !starting &&
    !chance
  )
    return 'tooBroad'
  for (const slot of allDiscSlotKeys) {
    const selected = mains[slot]
    if (
      selected &&
      (!slots.includes(slot) ||
        selected.some((stat) => !discSlotToMainStatKeys[slot].includes(stat)))
    )
      return 'mainConflict'
  }
  // The main stat meets its own requirement. Only refuse a requirement that
  // every allowed disc already meets that way, or a minimum none can reach.
  const allowed = slots.flatMap<string>(
    (slot) => mains[slot] ?? discSlotToMainStatKeys[slot]
  )
  if (
    required.some((stat) => allowed.every((main) => main === stat)) ||
    !allowed.some(
      (main) => useful.filter((stat) => stat !== main).length >= starting
    )
  )
    return 'mainConflict'
  return undefined
}

export function sameRule(a: DiscRule, b: DiscRule) {
  return a.agent === b.agent && a.name.trim() === b.name.trim()
}
export const discRule = ruleSchema.refine((rule) => !ruleIssue(rule))
export const discRules = z
  .array(discRule)
  .refine((rules) =>
    rules.every(
      (rule, i) => rules.findIndex((other) => sameRule(other, rule)) === i
    )
  )
