import {
  type CharacterKey,
  isCharacterKey,
} from '@zenless-companion/zzz/consts'
import type { ZzzDatabase } from '../Database'
import { DataEntry } from '../DataEntry'

type DiscFarming = { manual: CharacterKey[] }

/** Manual watches in priority order, independent of the owned roster. */
export class DiscFarmingEntry extends DataEntry<'discFarming', DiscFarming> {
  constructor(database: ZzzDatabase, initial?: DiscFarming) {
    super(database, 'discFarming', () => ({ manual: [] }), initial)
  }
  override validate(value: unknown) {
    if (!value || typeof value !== 'object' || !('manual' in value)) return
    const { manual } = value
    if (!Array.isArray(manual) || !manual.every(isCharacterKey)) return
    return { manual: [...new Set(manual)] }
  }
  receive(value: unknown, keepNotInImport: boolean) {
    const received = this.validate(value)
    if (!received) return false
    return this.replace(
      keepNotInImport
        ? { manual: [...new Set([...this.data.manual, ...received.manual])] }
        : received
    )
  }
  /** Uploads use receive so that merging preserves the player's order. */
  override importZOOD() {}
}
