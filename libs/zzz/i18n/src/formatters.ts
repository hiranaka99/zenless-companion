// The app uses a small set of locales and plain, fixed display options.
// Keep this independent of i18next so pure sort helpers can use it too.
function cached<Options, Formatter>(
  Format: new (locale?: string, options?: Options) => Formatter
) {
  const formats = new Map<string | undefined, Formatter>()
  return (locale?: string, options?: Options) => {
    const key = options ? JSON.stringify([locale, options]) : locale
    let format = formats.get(key)
    if (!format) {
      format = new Format(locale, options)
      formats.set(key, format)
    }
    return format
  }
}

export const getCollator = cached(Intl.Collator)
export const getDateTimeFormat = cached(Intl.DateTimeFormat)
export const getListFormat = cached(Intl.ListFormat)
export const getNumberFormat = cached(Intl.NumberFormat)
export const getRelativeTimeFormat = cached(Intl.RelativeTimeFormat)
