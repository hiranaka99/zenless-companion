import { dumpFile } from '@zenless-companion/common/pipeline'
import { getTooltipJSONData } from '@zenless-companion/zzz/dm'
import { processText } from './util'

// Terms of other game modes, such as Starfish and Three-Color Order
const otherModes = (id: string) => +id > 4_000_000 && +id < 4_000_060

export function dumpTooltips(fileDir: string) {
  dumpFile(
    `${fileDir}/tooltips_gen.json`,
    Object.fromEntries(
      Object.entries(getTooltipJSONData())
        .filter(([id]) => !otherModes(id))
        .map(([key, tooltip]) => [
          key,
          {
            name: tooltip.name,
            desc: processText(tooltip.desc, true),
          },
        ])
    )
  )
}
