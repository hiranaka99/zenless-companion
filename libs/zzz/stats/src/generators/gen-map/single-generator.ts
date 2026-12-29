import type { Tree } from '@nx/devkit'
import { isIn } from '@zenless-companion/common/util'
import { allCharacterKeys, allWengineKeys } from '@zenless-companion/zzz/consts'
import genMaps from './genMap'
import type { GenMapGeneratorSchema } from './schema'
export default async function genMapGenerator(
  tree: Tree,
  options: GenMapGeneratorSchema
) {
  const { map_type, map } = options
  switch (map_type) {
    case 'char':
      if (!isIn(allCharacterKeys, map))
        return console.error(`Character with key ${map} does not exist.`)
      break
    case 'wengine':
      if (!isIn(allWengineKeys, map))
        return console.error(`Wengine with key ${map} does not exist.`)
      break
    default:
      console.error('Invalid map type')
      return
  }
  await genMaps(tree, [options], true)
  console.log('Generated map.')
}
