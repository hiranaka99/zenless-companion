import {
  type CharacterKey,
  isCharacterKey,
} from '@zenless-companion/zzz/consts'
import { z } from 'zod'
import type { ZzzDatabase } from '../Database'
import { DataEntry } from '../DataEntry'

const strictnessSchema = z.union([
  z.enum(['generous', 'balanced', 'strict']),
  z.object({
    chance: z.number().int().min(1).max(100),
    useful: z.number().int().min(0).max(4),
    otherSets: z.boolean(),
  }),
])
export type LockStrictness = z.infer<typeof strictnessSchema>

type DiscFarming = { manual: CharacterKey[]; strictness: LockStrictness }

export function readLockStrictness(value: unknown) {
  return strictnessSchema.safeParse(value).data
}

/** Manual watches in priority order, independent of the owned roster. */
export class DiscFarmingEntry extends DataEntry<'discFarming', DiscFarming> {
  constructor(database: ZzzDatabase, initial?: DiscFarming) {
    super(
      database,
      'discFarming',
      () => ({ manual: [], strictness: 'balanced' }),
      initial
    )
  }
  override validate(
    value: unknown,
    fallback: LockStrictness = 'balanced'
  ): DiscFarming | undefined {
    if (!value || typeof value !== 'object' || !('manual' in value)) return
    const { manual } = value
    if (!Array.isArray(manual) || !manual.every(isCharacterKey)) return
    const strictness =
      'strictness' in value ? readLockStrictness(value.strictness) : undefined
    return { manual: [...new Set(manual)], strictness: strictness ?? fallback }
  }
  receive(value: unknown, keepNotInImport: boolean) {
    const received = this.validate(value, this.data.strictness)
    if (!received) return false
    return this.replace(
      keepNotInImport
        ? {
            ...this.data,
            manual: [...new Set([...this.data.manual, ...received.manual])],
          }
        : received
    )
  }
  /** Uploads use receive so that merging preserves the player's order. */
  override importZOOD() {}
}
