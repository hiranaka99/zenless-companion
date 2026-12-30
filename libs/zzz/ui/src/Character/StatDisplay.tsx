import { getUnitStr } from '@zenless-companion/common/util'
import { type StatKey, statKeyTextMap } from '@zenless-companion/zzz/consts'
import { StatLabel } from '@zenless-companion/zzz/svgicons/stat'

export function StatDisplay({
  statKey,
  showPercent = false,
}: {
  statKey: StatKey
  showPercent?: boolean
}) {
  return (
    <StatLabel statKey={statKey}>
      <span>
        {statKeyTextMap[statKey] ?? statKey}
        {showPercent && getUnitStr(statKey)}
      </span>
    </StatLabel>
  )
}
