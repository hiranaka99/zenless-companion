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
    expect(
      getDateTimeFormat(language, { month: 'long', timeZone: 'UTC' }).format(0)
    ).toBe(english ? 'January' : 'Januar')
  }
  expect(getListFormat().format(['A', 'B'])).toBe('A and B')
  expect(getListFormat({ type: 'unit' }).format(['A', 'B'])).toBe('A, B')
  expect(getRelativeTimeFormat({ numeric: 'auto' }).format(-1, 'day')).toBe(
    'yesterday'
  )
  expect(getCollator('de').compare('Ä', 'Z')).toBeLessThan(0)
  expect(getCollator('sv').compare('Ä', 'Z')).toBeGreaterThan(0)
})

// A page that forgets to register a text shows it only after a download. Parts
// that load later register their own.
const pages = {
  characters: {
    load: () => import('@zenless-companion/zzz/page-characters'),
    texts: [
      'page_characters',
      'page_wengine',
      'sheet',
      'charNames_gen',
      'discNames_gen',
    ],
  },
  discs: {
    load: () => import('@zenless-companion/zzz/page-discs'),
    texts: ['disc', 'page_characters', 'discNames_gen', 'statKey_gen'],
  },
  home: {
    load: () => import('@zenless-companion/zzz/page-home'),
    texts: ['page_home', 'charNames_gen'],
  },
  inventory: {
    load: () => import('@zenless-companion/zzz/page-inventory'),
    texts: ['page_inventory'],
  },
  optimize: {
    load: () => import('@zenless-companion/zzz/page-optimize'),
    texts: [
      'page_optimize',
      'page_characters',
      'page_wengine',
      'disc',
      'sheet',
      'upgrades',
      'whatWouldHelp',
      'bangbooNames_gen',
    ],
  },
  plan: {
    load: () => import('@zenless-companion/zzz/page-plan'),
    texts: ['page_plan', 'charNames_gen', 'discNames_gen', 'wengineNames_gen'],
  },
  pulls: {
    load: () => import('@zenless-companion/zzz/page-pulls'),
    texts: ['page_pulls', 'charNames_gen', 'wengineNames_gen'],
  },
  settings: {
    load: () => import('@zenless-companion/zzz/page-settings'),
    texts: [
      'page_settings',
      'common',
      'charNames_gen',
      'discNames_gen',
      'statKey_gen',
    ],
  },
  squads: {
    load: () => import('@zenless-companion/zzz/page-squads'),
    texts: [
      'page_squads',
      'bangbooNames_gen',
      'discNames_gen',
      'wengineNames_gen',
    ],
  },
  endgame: {
    load: () => import('@zenless-companion/zzz/page-squads/endgame'),
    texts: ['page_squads'],
  },
  simulate: {
    load: () => import('@zenless-companion/zzz/page-squads/simulate'),
    texts: ['page_simulate', 'page_optimize', 'sheet'],
  },
  wengines: {
    load: () => import('@zenless-companion/zzz/page-wengines'),
    texts: ['page_wengine', 'disc', 'charNames_gen', 'wengineNames_gen'],
  },
}
it.each(Object.entries(pages))(
  'registers the texts of the %s page with it',
  async (_, { load, texts }) => {
    vi.resetModules()
    await load()
    const { i18n } = await import('@zenless-companion/zzz/i18n')
    expect(texts.filter((ns) => !i18n.hasLoadedNamespace(ns))).toEqual([])
  }
)

it('keeps bundled route labels ready offline and loads generated descriptions only in English', async () => {
  const requests: string[] = []
  vi.stubGlobal('fetch', async (url: string) => {
    requests.push(url)
    return Response.json({})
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
  i18n.addResource(
    'en',
    'ui',
    'test.list',
    '{{names, list(type: disjunction)}}'
  )
  expect(i18n.t('ui:test.list', { names: ['Anby', 'Billy'] })).toBe(
    'Anby or Billy'
  )

  await i18n.changeLanguage('ja-JP')
  expect(i18n.resolvedLanguage).toBe('ja')
  expect(i18n.t('common:inventory')).toBe('Inventory')
  expect(i18n.t('ui:unknownGear.discs', { count: 1 })).toBe('1 Drive Disc')
  expect(requests).toEqual([])

  await i18n.loadNamespaces('tooltips_gen')
  expect(requests).toEqual(['./assets/locales/en/tooltips_gen.json'])
})
