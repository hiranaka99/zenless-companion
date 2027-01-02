import {
  allCharacterKeys,
  allDiscSetKeys,
  allDiscSubStatKeys,
  discSlotToMainStatKeys,
} from '@zenless-companion/zzz/consts'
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

export const discGuideEntry = z.tuple([z.enum(allCharacterKeys), override])
export const discGuides = z.partialRecord(z.enum(allCharacterKeys), override)
