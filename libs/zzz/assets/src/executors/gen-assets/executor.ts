import * as fs from 'node:fs'
import { workspaceRoot } from '@nx/devkit'
import {
  generateIndexFromObj,
  writeFileIfChanged,
} from '@zenless-companion/common/pipeline'
import { objMap } from '@zenless-companion/common/util'
import {
  DM2D_PATH,
  getBangbooIcons,
  getCharacterIds,
  getDiscIds,
  getWengineIds,
} from '@zenless-companion/zzz/dm'
import type { GenAssetsExecutorSchema } from './schema'

const destination = `${workspaceRoot}/libs/zzz/assets/src/gen`
type ImageGroup = Record<string, Record<string, string>>

// Interknot icons whose id doesn't follow the character icon id.
// Source: PartnerInfo.InterKnotIcon in the character data.
const interknotOverrides: Record<string, string> = {
  '1611': '69', // Claret
  '1601': '1603', // Sunbringer
}

/** The game's file name for every image, by its path in `gen` */
const imageFiles = (): Record<string, ImageGroup> => ({
  discs: objMap(getDiscIds().icons, (icon) => {
    const strKey = icon.match(/Suit([^/]+)\.png/)?.[1]
    if (!strKey) throw Error(`Failed to parse disc icon name: ${icon}`)
    return {
      circle: `Suit${strKey}.png`,
      cd_s: `ItemSuit${strKey}_S.png`,
      cd_a: `ItemSuit${strKey}_A.png`,
      cd_b: `ItemSuit${strKey}_B.png`,
    }
  }),
  chars: objMap(getCharacterIds().icons, (icon) => {
    const strKey = icon.match(/\d+$/)?.[0]
    if (!strKey) throw Error(`Failed to parse character icon name: ${icon}`)
    const interknot =
      interknotOverrides[strKey] ??
      (strKey.length <= 2 ? `00${strKey}` : strKey)
    return {
      full: `IconRole${strKey}.png`,
      circle: `IconRoleCircle${strKey}.png`,
      select: `IconRoleSelect${strKey}.png`,
      interknot: `IconInterKnotRole${interknot}.png`,
    }
  }),
  wengines: objMap(getWengineIds().icons, (icon) => {
    // weapon.json carries the stem, while individual records carry a full path.
    const strKey = icon
      .split('/')
      .at(-1)
      ?.replace(/\.png$/, '')
    if (!strKey) throw Error(`Failed to parse wengine icon name: ${icon}`)
    return {
      icon: `${strKey}.png`,
      big: `${strKey}Big.png`,
    }
  }),
  bangboos: objMap(getBangbooIcons(), (icon) => {
    const file = icon.match(/[^/]+\.png$/)?.[0]
    if (!file) throw Error(`Failed to parse Bangboo icon name: ${icon}`)
    return { icon: file }
  }),
})

export default async function runExecutor({
  fetchAssets,
}: GenAssetsExecutorSchema) {
  const copy = fetchAssets === 'local' && fs.existsSync(DM2D_PATH)
  if (!copy) console.log('No assets will be copied.')

  const indexes = objMap(imageFiles(), (items, group) => {
    const index: ImageGroup = {}
    for (const [key, images] of Object.entries(items)) {
      for (const [kind, file] of Object.entries(images)) {
        if (copy) {
          const source = `${DM2D_PATH}/${file.toLocaleLowerCase()}`
          if (fs.existsSync(source))
            writeFileIfChanged(
              `${destination}/${group}/${key}/${kind}.png`,
              fs.readFileSync(source)
            )
          else console.warn('Cannot find file', source)
        }

        // Multi-variant art stays beside its siblings on disk. Import only
        // one variant at a time, without a module for each piece of gear.
        if (group === 'bangboos') (index[key] ??= {})[kind] = kind
        else (index[kind] ??= {})[key] = `../${key}/${kind}`
      }
    }
    return index
  })
  await generateIndexFromObj(indexes, destination)
  return { success: true }
}
