import { getUnitStr } from '@zenless-companion/common/util'
import { type StatKey, statKeyTextMap } from '@zenless-companion/zzz/consts'
import { getStatIcon } from '@zenless-companion/zzz/svgicons/stat'

export function StatDisplay({
  statKey,
  showPercent = false,
  disableIcon = false,
}: {
  statKey: StatKey
  showPercent?: boolean
  disableIcon?: boolean
}) {
  // const { t: tk } = useTranslation('statKey_gen')
  const text = (
    <span>
      {statKeyTextMap[statKey] ?? statKey}
      {/* TODO: translation {tk(statKey)} */}
      {showPercent && getUnitStr(statKey)}
    </span>
  )
  if (disableIcon) return text
  return (
    <span>
      {getStatIcon(statKey)?.inline} {text}
    </span>
  )
}
