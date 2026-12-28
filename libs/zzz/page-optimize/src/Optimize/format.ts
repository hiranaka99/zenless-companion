import {
  getUnitStr,
  type Unit,
  valueString,
} from '@zenless-companion/common/util'
import {
  type DiscMainStatKey,
  statKeyTextMap,
} from '@zenless-companion/zzz/consts'

/** `valueString` with thousands separators, for the values of builds. */
export const groupedValue = (value: number, unit?: Unit) =>
  valueString(value, unit).replace(/\d+/, (whole) =>
    Number(whole).toLocaleString('en')
  )

/** A final stat. Every percentage has one decimal, so that columns line up. */
export const statValue = (value: number, unit?: Unit) =>
  unit === '%' ? `${(value * 100).toFixed(1)}%` : groupedValue(value, unit)

/** Short enough for a caption. The unit only shows where a flat stat exists. */
export function shortStat(key: DiscMainStatKey) {
  const name = (statKeyTextMap[key] ?? key).replace(/ Bonus$/, '')
  return ['hp_', 'atk_', 'def_'].includes(key) ? name + getUnitStr(key) : name
}
