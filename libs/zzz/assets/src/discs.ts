import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import discs from './gen/discs'

export function discDefIcon(setKey: DiscSetKey) {
  return discs[setKey].circle
}
