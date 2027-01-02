import type {
  TagMapNodeEntries as BaseTagMapNodeEntries,
  TagMapNodeEntry as BaseTagMapNodeEntry,
} from '@zenless-companion/game-opt/engine'
import type { Tag } from './read'

export * from './listing'
export * from './read'
export * from './sheet'
export * from './tag'

export type TagMapNodeEntry = BaseTagMapNodeEntry<Tag>
export type TagMapNodeEntries = BaseTagMapNodeEntries<Tag>
