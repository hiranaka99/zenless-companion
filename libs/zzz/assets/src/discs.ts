import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import circles from './gen/discs/circle'

export function discDefIcon(setKey: DiscSetKey) {
  return circles[setKey]
}
