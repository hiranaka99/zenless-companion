import { getNumberFormat } from '@zenless-companion/zzz/i18n/formatters'
import { useTranslation } from 'react-i18next'

/** A time of the fight, such as 1:05 */
export function clock(ms: number) {
  const seconds = Math.round(ms / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export function useFormats() {
  const { language } = useTranslation().i18n
  const short = getNumberFormat(language, {
    notation: 'compact',
    maximumSignificantDigits: 3,
  })
  const percent = getNumberFormat(language, {
    style: 'percent',
    maximumFractionDigits: 1,
  })
  const share = getNumberFormat(language, {
    style: 'percent',
    maximumFractionDigits: 0,
  })
  return {
    /** Such as 51.4M. The simulation isn't exact enough for more. */
    damage: (value: number) => short.format(value),
    percent: (value: number) => percent.format(value),
    share: (value: number) =>
      value > 0 && value < 0.005
        ? `<${share.format(0.01)}`
        : share.format(value),
  }
}

/** Keep the precise order visible when several visits round to the same second. */
export function visitTime(visits: readonly { atMs: number }[], index: number) {
  const ms = visits[index].atMs
  const label = clock(ms)
  const tied = [visits[index - 1], visits[index + 1]].some(
    (other) => other && clock(other.atMs) === label
  )
  if (!tied) return label
  return `${clock(Math.floor(ms / 1000) * 1000)}.${String(Math.floor(ms % 1000)).padStart(3, '0')}`
}
