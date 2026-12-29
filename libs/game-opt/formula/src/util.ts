import type {
  Sheet,
  Tag,
  TagMapNodeEntries,
  TagMapNodeEntry,
} from '@zenless-companion/game-opt/engine'
import { tag } from '@zenless-companion/game-opt/engine'

export function registerEquipment<Tag_ extends Tag>(
  specificSheet: Sheet<Tag_>,
  ...data: (TagMapNodeEntry<Tag_> | TagMapNodeEntries<Tag_>)[]
): TagMapNodeEntries<Tag_> {
  // Wearers and Search candidates bind the specific sheet directly.
  const sheetTag = Object.freeze({ sheet: specificSheet })
  function internal({
    tag: oldTag,
    value,
  }: TagMapNodeEntry<Tag_>): TagMapNodeEntry<Tag_> {
    // Sheet-specific `enemy` stats adds to `enemyDeBuff` instead
    if (oldTag.et === 'enemy')
      oldTag = Object.freeze({ ...oldTag, et: 'enemyDeBuff' })
    // Keep addOnce / stackToken stackIn on the non-stack group sheet.
    if (
      oldTag.qt === 'stackIn' ||
      oldTag.qt === 'stackTmp' ||
      oldTag.qt === 'stackOut'
    )
      return { tag: oldTag, value }
    // Special entries (usually stack count) that override `stack`
    if (oldTag.sheet === specificSheet) return { tag: oldTag, value }

    // Keep the source sheet on the value for buff and conditional discovery.
    if (
      value.op === 'reread' ||
      // Make sure that adding `sheet:<key>` and removing `et:*Buff` are separate steps
      ((value.op === 'tag' || value.op === 'read') &&
        !oldTag.et?.endsWith('Buff'))
    )
      // Reuses `value` since it is already changing tags
      value = { ...value, tag: Object.freeze({ ...value.tag, ...sheetTag }) }
    else value = tag(value, sheetTag)
    return { tag: Object.freeze({ ...oldTag, ...sheetTag }), value }
  }
  return data.flat().map(internal)
}
