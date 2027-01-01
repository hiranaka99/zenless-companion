import type { CharacterKey } from '@zenless-companion/zzz/consts'

export { default as characterCircles } from './gen/chars/circle'
export { default as characterPortraits } from './gen/chars/full'
export { default as characterInterknot } from './gen/chars/interknot'
export { default as characterSelections } from './gen/chars/select'

/**
 * How many times wider than its place to draw a portrait that is wider than it
 * is tall. Fitted whole, the Agent would be smaller than the others.
 */
export const portraitSpread: Partial<Record<CharacterKey, number>> = {
  Pyrois: 1.25,
  Remielle: 2.15,
}
