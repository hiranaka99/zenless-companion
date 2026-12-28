import { followSlotCopies, slotCopyHeader } from '@zenless-companion/zzz/db'
import { useSyncExternalStore } from 'react'

export function useSlotCopyHeader(slot: number) {
  return useSyncExternalStore(followSlotCopies, () => slotCopyHeader(slot))
}
