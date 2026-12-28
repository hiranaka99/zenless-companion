import type { DiscSetKey } from '@zenless-companion/zzz/consts'
// biome-ignore lint/style/noRestrictedImports: zzz/assets has only the circles.
import discs from '../../../assets/src/gen/discs'

const cases = { S: 'cd_s', A: 'cd_a', B: 'cd_b' } as const

/** The disc in its case, for where it is shown large. */
export const discCaseArt = (setKey: DiscSetKey, rarity: keyof typeof cases) =>
  discs[setKey][cases[rarity]]
