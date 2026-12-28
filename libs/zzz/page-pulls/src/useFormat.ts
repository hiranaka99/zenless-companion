import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

/** Dates, from Unix seconds, and averages in the player's language. */
export function useFormat() {
  const { i18n } = useTranslation()
  const { language } = i18n
  return useMemo(() => {
    const dates = (options: Intl.DateTimeFormatOptions) => {
      const format = new Intl.DateTimeFormat(language, options)
      return (time: number) => format.format(time * 1000)
    }
    const decimal = new Intl.NumberFormat(language, {
      maximumFractionDigits: 1,
    })
    return {
      date: dates({ dateStyle: 'medium' }),
      shortDate: dates({ dateStyle: 'short' }),
      dateTime: dates({ dateStyle: 'medium', timeStyle: 'short' }),
      average: (value: number) => decimal.format(value),
    }
  }, [language])
}
