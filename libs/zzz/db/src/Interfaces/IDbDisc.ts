import type { DiscSlotKey } from '@zenless-companion/zzz/consts'
import type { IDisc } from '@zenless-companion/zzz/schema'

export interface ICachedDisc extends IDisc {
  id: string
}

export type DiscIds = Record<DiscSlotKey, string | undefined>
