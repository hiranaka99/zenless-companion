import phases from './common/phases'

export { wengineThumbnail } from './wengineThumbnails.mjs'

export type WenginePhaseKey = keyof typeof phases

export function wenginePhaseIcon(pk: WenginePhaseKey) {
  return phases[pk]
}
