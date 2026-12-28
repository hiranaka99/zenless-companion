import { dumpFile } from '@zenless-companion/common/pipeline'
import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { getDiscsDetailedJSONData } from '@zenless-companion/zzz/dm'
import { processText } from './util'
export function dumpDiscs(fileDir: string) {
  const discNames = {} as Record<DiscSetKey, string>

  Object.entries(getDiscsDetailedJSONData()).forEach(([setKey, discData]) => {
    discNames[setKey] = discData.name

    dumpFile(`${fileDir}/disc_${setKey}_gen.json`, {
      name: discData.name,
      desc2: processText(discData.desc2),
      desc4: processText(discData.desc4),
    })
  })
  dumpFile(`${fileDir}/discNames_gen.json`, discNames)
}
