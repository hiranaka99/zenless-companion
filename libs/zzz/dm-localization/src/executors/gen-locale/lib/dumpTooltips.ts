import { dumpFile } from '@zenless-companion/common/pipeline'
import { getTooltipJSONData } from '@zenless-companion/zzz/dm'
import { processText } from './util'

export function dumpTooltips(fileDir: string) {
  dumpFile(
    `${fileDir}/tooltips_gen.json`,
    Object.fromEntries(
      Object.entries(getTooltipJSONData()).map(([key, tooltip]) => [
        key,
        {
          name: tooltip.name,
          desc: processText(tooltip.desc, true),
        },
      ])
    )
  )
}
