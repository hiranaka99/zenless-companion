import {
  type BangbooKey,
  type CharacterKey,
  isCharacterKey,
  isWengineKey,
  type WengineKey,
} from '@zenless-companion/zzz/consts'
// The entry point of `dm` reads files, so it can't run in a browser.
// biome-ignore lint/style/noRestrictedImports: only the ID map
import { BangbooIdMap } from '../../dm/src/dm/bangboo/consts'
// biome-ignore lint/style/noRestrictedImports: only the ID map
import characterIds from '../../dm/src/dm/character/characterIdMap.json'
// biome-ignore lint/style/noRestrictedImports: only the ID map
import wengineIds from '../../dm/src/dm/wengine/wengineIdMap.json'
import page_pulls from '../../localization/assets/locales/en/page_pulls.json'

export type PullItem =
  | { kind: 'agent'; key: CharacterKey }
  | { kind: 'wengine'; key: WengineKey }
  /** Only the Bangboo that raise an Agent's DMG have a key. */
  | { kind: 'bangboo'; id: string; key?: BangbooKey }
  | { kind: 'unknown'; type: 'agent' | 'wengine' | 'bangboo' | 'item' }

const bangbooKeys: Record<string, BangbooKey | undefined> = BangbooIdMap

/** What the game's own item ID stands for. */
export function pullItem(itemId: number): PullItem {
  const id = String(itemId)
  const agent = (characterIds as Record<string, string>)[id]
  if (isCharacterKey(agent)) return { kind: 'agent', key: agent }
  const wengine = (wengineIds as Record<string, string>)[id]
  if (isWengineKey(wengine)) return { kind: 'wengine', key: wengine }
  if (Object.hasOwn(page_pulls.bangboo, id))
    return { kind: 'bangboo', id, key: bangbooKeys[id] }
  return { kind: 'unknown', type: unknownType(id) }
}

function unknownType(id: string) {
  if (/^1\d{3}$/.test(id)) return 'agent'
  if (/^1[234]\d{3}$/.test(id)) return 'wengine'
  return /^5[34]\d{3}$/.test(id) ? 'bangboo' : 'item'
}
