import { i18n } from '@zenless-companion/zzz/i18n'
import {
  getCollator,
  getDateTimeFormat,
  getListFormat,
  getNumberFormat,
  getRelativeTimeFormat,
} from '@zenless-companion/zzz/i18n/formatters'

it('keeps locale and display options distinct across repeated formatting', () => {
  for (const language of ['en-US', 'de-DE', 'en-US']) {
    const english = language === 'en-US'
    expect(getNumberFormat(language).format(1234.5)).toBe(
      english ? '1,234.5' : '1.234,5'
    )
    expect(
      getNumberFormat(language, { maximumFractionDigits: 0 }).format(1234.5)
    ).toBe(english ? '1,235' : '1.235')
    expect(getListFormat(language).format(['A', 'B'])).toBe(
      english ? 'A and B' : 'A und B'
    )
    expect(
      getRelativeTimeFormat(language, { numeric: 'auto' }).format(-1, 'day')
    ).toBe(english ? 'yesterday' : 'gestern')
    expect(
      getDateTimeFormat(language, { month: 'long', timeZone: 'UTC' }).format(0)
    ).toBe(english ? 'January' : 'Januar')
  }
  expect(getCollator('de').compare('Ä', 'Z')).toBeLessThan(0)
  expect(getCollator('sv').compare('Ä', 'Z')).toBeGreaterThan(0)
})

it('keeps bundled route labels ready offline and loads generated descriptions only in English', async () => {
  const requests: string[] = []
  vi.stubGlobal('fetch', async (url: string) => {
    requests.push(url)
    return Response.json({})
  })
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })

  await i18n.changeLanguage('de-DE')
  await import('@zenless-companion/zzz/page-home')
  await import('@zenless-companion/zzz/page-wengines')
  for (const ns of [
    'page_home',
    'page_wengine',
    'disc',
    'common',
    'charNames_gen',
  ])
    expect(i18n.hasLoadedNamespace(ns), ns).toBe(true)
  expect(i18n.t('header:tabs.wengines')).toBe('W-Engines')
  expect(i18n.t('ui:liveImport.lockedInventory')).toContain(
    'Live Import manages this inventory'
  )
  expect(i18n.t('page_home:quickLinksCard.title')).toBe('Quick links')
  expect(i18n.t('page_wengine:wengineFilterTitle')).toBe('W-Engine filters')
  expect(i18n.t('disc:rank')).toBe('Rank')
  expect(i18n.t('common:inventory')).toBe('Inventar')

  await i18n.changeLanguage('ja-JP')
  expect(i18n.resolvedLanguage).toBe('ja')
  expect(i18n.t('common:inventory')).toBe('Inventory')
  expect(requests).toEqual([])

  await i18n.loadNamespaces('tooltips_gen')
  expect(requests).toEqual(['./assets/locales/en/tooltips_gen.json'])
})
