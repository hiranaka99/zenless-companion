import { writeFileIfChanged } from '@zenless-companion/common/pipeline'
import { PROJROOT_PATH } from '../../consts'
import { getCharacterIds, getDiscIds, getWengineIds } from '../../dm'

export default async function generateIdMaps() {
  for (const [kind, ids] of Object.entries({
    character: getCharacterIds(),
    disc: getDiscIds(),
    wengine: getWengineIds(),
  }))
    writeFileIfChanged(
      `${PROJROOT_PATH}/src/dm/${kind}/${kind}IdMap.json`,
      `${JSON.stringify(ids.all, null, 2)}\n`
    )
  return { success: true }
}
