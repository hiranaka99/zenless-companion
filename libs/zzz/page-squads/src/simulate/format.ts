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
    share: (value: number) => share.format(value),
  }
}
