import { ambiguousLevel, getLevelString } from '@zenless-companion/zzz/consts'
import type { ICachedWengine } from '@zenless-companion/zzz/db'

/** At a promotion boundary, the cap distinguishes two valid levels. */
export function wengineLevelLabel({ level, modification }: ICachedWengine) {
  return ambiguousLevel(level)
    ? getLevelString(level, modification)
    : String(level)
}
