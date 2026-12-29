import {
  type CharacterKey,
  isCharacterKey,
} from '@zenless-companion/zzz/consts'
import type { ZzzDatabase } from '../Database'
import { DataEntry } from '../DataEntry'

export type LockStrictness =
  | 'generous'
  | 'balanced'
  | 'strict'
  | { chance: number; useful: number; otherSets: boolean }

type DiscFarming = { manual: CharacterKey[]; strictness: LockStrictness }

export function readLockStrictness(value: unknown): LockStrictness | undefined {
  if (value === 'balanced' || value === 'strict' || value === 'generous')
    return value
  if (
    !value ||
    typeof value !== 'object' ||
    !('chance' in value) ||
    !('useful' in value) ||
    !('otherSets' in value)
  )
    return
  const { chance, useful, otherSets } = value
  if (
    typeof chance === 'number' &&
    Number.isInteger(chance) &&
    chance >= 1 &&
    chance <= 100 &&
    typeof useful === 'number' &&
    Number.isInteger(useful) &&
    useful >= 0 &&
    useful <= 4 &&
    typeof otherSets === 'boolean'
  )
    return { chance, useful, otherSets }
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
