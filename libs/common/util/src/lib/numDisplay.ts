export type Unit = '' | '%' | 's' | '/s'
/**
 * Print out a number in percent with fixed decimal places
 */
export function valueString(
  value: number,
  unit: Unit = '',
  fixed = -1
): string {
  if (!Number.isFinite(value)) {
    if (value > 0) return '\u221E'
    if (value < 0) return '-\u221E'
    return 'NaN'
  }
  if (unit === '%') value *= 100
  if (Number.isInteger(value)) fixed = 0
  else if (fixed === -1) {
    if (unit === '%') fixed = 1
    else
      fixed =
        Math.abs(value) < 10
          ? 3
          : Math.abs(value) < 1000
            ? 2
            : Math.abs(value) < 10000
              ? 1
              : 0
  }
  return `${value.toFixed(fixed)}${unit}`
}
export function isPercentStat(key: string): boolean {
  return key.endsWith('_')
}
/** `valueString` with thousands separators, for values such as DMG. */
export const groupedValue = (value: number, unit?: Unit) =>
  valueString(value, unit).replace(/\d+/, (whole) =>
    Number(whole).toLocaleString('en')
  )

/** `groupedValue` with one decimal for every percentage, so that columns line up. */
export const alignedValue = (value: number, unit?: Unit) =>
  unit === '%' && Number.isFinite(value)
    ? `${(value * 100).toFixed(1)}%`
    : groupedValue(value, unit)

export function getUnitStr(key: string): Unit {
  if (isPercentStat(key)) return '%'
  return ''
}

/** Equipment shows one decimal even for whole percentages. */
export function statValueString(value: number, statKey: string) {
  return isPercentStat(statKey)
    ? `${(value * 100).toFixed(1)}%`
    : value.toFixed(0)
}
