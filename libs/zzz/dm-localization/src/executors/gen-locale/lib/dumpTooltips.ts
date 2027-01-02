import { dumpFile } from '@zenless-companion/common/pipeline'
import { getTooltipJSONData } from '@zenless-companion/zzz/dm'
import { processText } from './util'

// Terms of other game modes, such as Starfish and Three-Color Order, which no
// text in the app links to (ZZZ 3.4):
// https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/noun.json#L650-L998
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
