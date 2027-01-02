import {
  type BangbooKey,
  type CharacterKey,
  isCharacterKey,
  isWengineKey,
  type WengineKey,
} from '@zenless-companion/zzz/consts'
import { bangbooNames } from '@zenless-companion/zzz/stats/inventory'
// The entry point of `dm` reads files, so it can't run in a browser.
// biome-ignore lint/style/noRestrictedImports: only the ID map
import { BangbooIdMap } from '../../dm/src/dm/bangboo/consts'
// biome-ignore lint/style/noRestrictedImports: only the ID map
import characterIds from '../../dm/src/dm/character/characterIdMap.json'
// biome-ignore lint/style/noRestrictedImports: only the ID map
import wengineIds from '../../dm/src/dm/wengine/wengineIdMap.json'

export type PullItem =
  | { kind: 'agent'; key: CharacterKey }
  | { kind: 'wengine'; key: WengineKey }
  /** Only the Bangboo that raise an Agent's DMG have a key. */
  | { kind: 'bangboo'; id: string; name: string; key?: BangbooKey }
  | { kind: 'unknown'; type: 'agent' | 'wengine' | 'bangboo' | 'item' }

const bangbooKeys: Record<string, BangbooKey | undefined> = BangbooIdMap

const items = new Map<number, PullItem>()
for (const [id, key] of Object.entries(characterIds)) {
  if (isCharacterKey(key)) items.set(Number(id), { kind: 'agent', key })
}
for (const [id, key] of Object.entries(wengineIds)) {
  if (isWengineKey(key)) items.set(Number(id), { kind: 'wengine', key })
}
for (const [id, name = ''] of Object.entries(bangbooNames)) {
  items.set(Number(id), { kind: 'bangboo', id, name, key: bangbooKeys[id] })
}

/** What the game's own item ID stands for. */
export function pullItem(itemId: number): PullItem {
  return (
    items.get(itemId) ?? { kind: 'unknown', type: unknownType(String(itemId)) }
  )
}

function unknownType(id: string) {
  if (/^1\d{3}$/.test(id)) return 'agent'
  if (/^1[234]\d{3}$/.test(id)) return 'wengine'
  return /^5[34]\d{3}$/.test(id) ? 'bangboo' : 'item'
}
