import {
  allCharacterKeys,
  allDiscSetKeys,
  allDiscSubStatKeys,
  type CharacterKey,
  type DiscSubStatKey,
  discSlotToMainStatKeys,
} from '@zenless-companion/zzz/consts'
import {
  getRecommendedDiscs,
  type RecommendedDiscs,
} from '@zenless-companion/zzz/stats/recommended-discs'
import { z } from 'zod'

function choices<T extends string>(keys: readonly T[]) {
  return z
    .array(z.enum(keys))
    .min(1)
    .refine((list) => new Set(list).size === list.length)
}

const override = z
  .strictObject({
    sets: choices(allDiscSetKeys),
    slot4: choices(discSlotToMainStatKeys['4']),
    slot5: choices(discSlotToMainStatKeys['5']),
    slot6: choices(discSlotToMainStatKeys['6']),
    useful: choices(allDiscSubStatKeys),
  })
  .partial()
  .refine((value) => Object.values(value).some(Boolean))

export const discGuides = z.partialRecord(z.enum(allCharacterKeys), override)
export type DiscGuide = RecommendedDiscs & { useful?: DiscSubStatKey[] }

// Untouched fields should keep following game updates. The order of picks
// doesn't matter, but choosing substats manually always replaces trial rolls.
export function guideOverrides(agent: CharacterKey, guide: DiscGuide) {
  const defaults = getRecommendedDiscs(agent)
  const changes: z.infer<typeof override> = {}
  function differs<T>(values: T[], original: T[]) {
    return (
      values.length !== original.length ||
      values.some((key) => !original.includes(key))
    )
  }
  if (differs(guide.sets, defaults.sets)) changes.sets = guide.sets
  for (const field of ['slot4', 'slot5', 'slot6'] as const) {
    if (differs(guide[field], defaults[field])) changes[field] = guide[field]
  }
  if (guide.useful) changes.useful = guide.useful
  return changes
}
