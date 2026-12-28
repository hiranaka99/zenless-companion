import { dumpFile } from '@zenless-companion/common/pipeline'
import { objMap } from '@zenless-companion/common/util'
import {
  type BangbooData,
  getBangbooDetailedJSONData,
} from '@zenless-companion/zzz/dm'
import { processText } from './util'

const skill = (levels: BangbooData['activeSkill']) => ({
  name: levels[0].name,
  descs: levels.map(({ desc }) => processText(desc)),
})

export function dumpBangboos(fileDir: string) {
  const bangboos = getBangbooDetailedJSONData()
  for (const [key, data] of Object.entries(bangboos))
    dumpFile(`${fileDir}/bangboo_${key}_gen.json`, {
      name: data.name,
      activeSkill: skill(data.activeSkill),
      additionalAbility: skill(data.additionalAbility),
    })
  dumpFile(
    `${fileDir}/bangbooNames_gen.json`,
    objMap(bangboos, ({ name }) => name)
  )
}
