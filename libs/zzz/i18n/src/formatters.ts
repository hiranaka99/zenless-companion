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
export const getNumberFormat = cached(Intl.NumberFormat)

// These two write words into the texts, which are only in English.
const listFormat = cached(Intl.ListFormat)
export const getListFormat = (options?: Intl.ListFormatOptions) =>
  listFormat('en', options)
const relativeTimeFormat = cached(Intl.RelativeTimeFormat)
export const getRelativeTimeFormat = (
  options?: Intl.RelativeTimeFormatOptions
) => relativeTimeFormat('en', options)
