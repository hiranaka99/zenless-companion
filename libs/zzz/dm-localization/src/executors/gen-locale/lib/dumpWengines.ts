import { dumpFile } from '@zenless-companion/common/pipeline'
import type { WengineKey } from '@zenless-companion/zzz/consts'
import { getWengineDetailedJSONData } from '@zenless-companion/zzz/dm'
import { processText } from './util'
export function dumpWengines(fileDir: string) {
  const wengineNames = {} as Record<WengineKey, string>

  Object.entries(getWengineDetailedJSONData()).forEach(
    ([wKey, wengineData]) => {
      wengineNames[wKey] = wengineData.name

      dumpFile(`${fileDir}/wengine_${wKey}_gen.json`, {
        name: wengineData.name,
        desc3: processText(wengineData.desc3),
        phase: wengineData.phase[0].name,
        phaseDescs: wengineData.phase.map((phase) => processText(phase.desc)),
      })
    }
  )
  dumpFile(`${fileDir}/wengineNames_gen.json`, wengineNames)
}
