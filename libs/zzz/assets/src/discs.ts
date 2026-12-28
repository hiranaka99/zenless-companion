import type { DiscRarityKey, DiscSetKey } from '@zenless-companion/zzz/consts'
import discs from './gen/discs'

export function discDefIcon(setKey: DiscSetKey) {
  return discs[setKey].circle
}

const cases = { S: 'cd_s', A: 'cd_a', B: 'cd_b' } as const

/** The MiniDisc in its case, with the rank on it. */
export function discCase(setKey: DiscSetKey, rarity: DiscRarityKey) {
  return discs[setKey][cases[rarity]]
}
