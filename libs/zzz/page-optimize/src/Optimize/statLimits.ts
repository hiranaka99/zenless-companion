import { getUnitStr } from '@zenless-companion/common/util'
import { statKeyTextMap } from '@zenless-companion/zzz/consts'
import type { BonusStatTag, StatFilterTag } from '@zenless-companion/zzz/db'
import { getTagLabel } from '@zenless-companion/zzz/formula-ui'
import { LIMIT_TOLERANCE, type LimitCheck } from '@zenless-companion/zzz/solver'

/** The name of a stat without whether it is initial or in combat. */
export function statLimitLabel({ q, attribute }: StatFilterTag | BonusStatTag) {
  return statKeyTextMap[getTagLabel({ q, attribute })] ?? q
}

/** Rounds towards the limit's failing side, so 49.96% never reads as 50.0%. */
export function reachableText({ filter, reachable }: LimitCheck) {
  const unit = getUnitStr(filter.tag.q)
  const scale = unit ? 10 : 1
  const round = filter.isMax ? Math.ceil : Math.floor
  const slack = filter.isMax ? -LIMIT_TOLERANCE : LIMIT_TOLERANCE
  return `${(round((reachable + slack) * scale) / scale).toFixed(unit ? 1 : 0)}${unit}`
}
