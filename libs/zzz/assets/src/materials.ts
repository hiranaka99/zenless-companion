import materials from './common/material'

/** The picture of an upgrade material, by the game's item ID. */
export function materialAsset(id: string): string | undefined {
  return materials[id]
}
