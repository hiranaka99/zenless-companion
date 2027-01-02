import { getUnitStr } from '@zenless-companion/common/util'
import {
  type DiscMainStatKey,
  type DiscSubStatKey,
  statKeyTextMap,
} from '@zenless-companion/zzz/consts'

/** Short enough for a caption. The unit only shows where a flat stat exists. */
export function shortStat(key: DiscMainStatKey | DiscSubStatKey) {
  const name = (statKeyTextMap[key] ?? key).replace(/ Bonus$/, '')
  return ['hp_', 'atk_', 'def_'].includes(key) ? name + getUnitStr(key) : name
}
