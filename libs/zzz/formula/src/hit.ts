import type { Tag } from './data/util'

/** Drop calc/runtime keys before meta lookup, display, or persistence. */
export function stripCalcContextTag(tag: Tag): Tag {
  const { src, dst, preset, ...rest } = tag
  return rest
}
