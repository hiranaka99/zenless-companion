import type { DiscSlotKey } from '@zenless-companion/zzz/consts'
import type { ICharacter } from '@zenless-companion/zzz/schema'

export interface ICharMeta {
  description: string
  /** Talent sheet categories collapsed in the optimize target picker / stats panel. */
  collapsedOptCategories: string[]
  /** Whether other Agents' searches leave this Agent's gear out. */
  keepGear?: boolean
}

export interface ICachedCharacter extends ICharacter {
  equippedDiscs: Record<DiscSlotKey, string | undefined>
  equippedWengine?: string
}
