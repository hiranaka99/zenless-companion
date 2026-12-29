import type { Tree } from '@nx/devkit'
import { allCharacterKeys, allWengineKeys } from '@zenless-companion/zzz/consts'
import genMaps from './genMap'
export default async function genMapGenerator(tree: Tree) {
  await genMaps(tree, [
    ...allCharacterKeys.map((map) => ({ map_type: 'char', map })),
    ...allWengineKeys.map((map) => ({ map_type: 'wengine', map })),
  ])
}
