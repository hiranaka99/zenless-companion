import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { createTestDBStorage } from '@zenless-companion/common/database'
import { getContrastRatio } from '@zenless-companion/common/ui'
import { initialWengine, ZzzDatabase } from '@zenless-companion/zzz/db'
import PageDiscs from '@zenless-companion/zzz/page-discs'
import PageWengine from '@zenless-companion/zzz/page-wengines'
import { setGearView } from '@zenless-companion/zzz/ui/inventory-grid'
import charNames_gen from '../../../../libs/zzz/dm-localization/assets/locales/en/charNames_gen.json'
import header from '../../../../libs/zzz/localization/assets/locales/en/header.json'
import { addDisc } from './gearTestUtils'
import { i18n, page } from './inventoryTestUtils'

beforeAll(() => {
  i18n.addResourceBundle('en', 'header', header)
  i18n.addResourceBundle('en', 'charNames_gen', charNames_gen)
})
afterEach(() => {
  act(() => setGearView('cards'))
})

function gear() {
  const db = new ZzzDatabase(1, createTestDBStorage())
  addDisc(db, '1', { setKey: 'AstralVoice', level: 15, location: 'Nicole' })
  addDisc(db, '4', { setKey: 'SwingJazz', level: 3, rarity: 'A' })
  addDisc(db, '6', { setKey: 'ChaosJazz', level: 9 })
  db.wengines.new({ ...initialWengine('TheVault'), level: 50 })
  db.wengines.new({ ...initialWengine('LunarPleniluna'), level: 60 })
  return db
}

const rows = () =>
  within(screen.getByRole('table')).getAllByRole('row').slice(1)

it.each([
  ['discs', <PageDiscs key="discs" />],
  ['wengines', <PageWengine key="wengines" />],
] as const)(
  'links both Gear pages and marks %s as the current one',
  (current, element) => {
    render(page(gear(), element))
    const nav = within(screen.getByRole('navigation', { name: 'Gear' }))
    const links = nav.getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual([
      'Discs 3',
      'W-Engines 2',
    ])
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '#/discs',
      '#/wengines',
    ])
    expect(
      nav.getByRole('link', { current: 'page' }).getAttribute('href')
    ).toBe(`#/${current}`)
  }
)

it('shows each disc in the case art of its rank', () => {
  render(page(gear(), <PageDiscs />))
  const cases = screen
    .getAllByRole('listitem')
    .map((card) => card.querySelector('img')!.getAttribute('src'))
  expect(cases).toEqual([
    expect.stringMatching(/cd_s/i),
    expect.stringMatching(/cd_s/i),
    expect.stringMatching(/cd_a/i),
  ])
})

it('finds discs by set, slot, main stat and owner, and clears the search with the filters', () => {
  render(page(gear(), <PageDiscs />))
  const search = screen.getByRole<HTMLInputElement>('textbox', {
    name: 'Search discs',
  })
  const names = () =>
    screen.queryAllByRole('listitem').map((card) => card.textContent)
  for (const [query, name] of [
    ['jazz', /Swing Jazz|Chaos Jazz/],
    ['  SWING  jazz ', /Swing Jazz/],
    ['slot 6', /Chaos Jazz/],
    ['nicole', /Astral Voice/],
  ] as const) {
    fireEvent.change(search, { target: { value: query } })
    expect(names().length).toBe(query === 'jazz' ? 2 : 1)
    for (const text of names()) expect(text).toMatch(name)
  }
  fireEvent.change(search, { target: { value: 'nothing' } })
  const count = screen.getByRole('status')
  expect(count.textContent).toBe('0 of 3 discs')
  expect(count.closest('.sr-only')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }))
  expect(search.value).toBe('')
  // The tab has the total, so only a screen reader hears it again.
  expect(count.textContent).toBe('3 discs')
  expect(count.closest('.sr-only')).toBeTruthy()
  expect(names()).toHaveLength(3)
})

it('sorts the disc table by its headings and remembers the view', () => {
  const db = gear()
  const { unmount } = render(page(db, <PageDiscs />))
  fireEvent.click(screen.getByRole('radio', { name: 'Table' }))
  expect(screen.queryByRole('list')).toBeNull()
  const level = screen.getByRole('columnheader', { name: 'Level' })
  expect(level.getAttribute('aria-sort')).toBe('descending')
  // The heading shows the direction. The newest order has no heading.
  const direction = () =>
    screen.queryByRole('button', { name: /^(Ascending|Descending)$/ })
  expect(direction()).toBeNull()
  act(() => {
    db.displayDisc.set({ sortType: 'newest' })
  })
  expect(direction()).toBeTruthy()
  act(() => {
    db.displayDisc.set({ sortType: 'level' })
  })
  const sets = () =>
    rows().map(
      (row) => /Astral Voice|Swing Jazz|Chaos Jazz/.exec(row.textContent!)?.[0]
    )
  expect(sets()).toEqual(['Astral Voice', 'Chaos Jazz', 'Swing Jazz'])
  fireEvent.click(within(level).getByRole('button'))
  expect(level.getAttribute('aria-sort')).toBe('ascending')
  expect(sets()).toEqual(['Swing Jazz', 'Chaos Jazz', 'Astral Voice'])
  fireEvent.click(
    within(screen.getByRole('columnheader', { name: 'Slot' })).getByRole(
      'button'
    )
  )
  expect(db.displayDisc.get().sortType).toBe('slot')
  fireEvent.click(within(rows()[0]).getByRole('button', { name: 'Unlocked' }))
  expect(db.discs.values.filter((disc) => disc.lock)).toHaveLength(1)
  unmount()

  render(page(db, <PageWengine />))
  expect(rows()).toHaveLength(2)
  expect(rows()[0].textContent).toContain('[Lunar] Pleniluna')
  const wengineSort = db.displayWengine.get().sortType
  expect(!!direction()).toBe(!['name', 'level'].includes(wengineSort))
  expect(
    within(rows()[1]).getByRole('button', { name: /^Edit The Vault/ })
  ).toBeTruthy()
})

it('keeps the text of the filter bar at 4.5:1 contrast on every surface', () => {
  const css = readFileSync(join(__dirname, '../styles.css'), 'utf8')
  const token = (name: string) => {
    const color = new RegExp(`--${name}: (#[0-9a-f]{6});`).exec(css)?.[1]
    if (!color) throw Error(`No color for ${name}`)
    return color
  }
  for (const surface of ['background', 'card', 'popover', 'strip'])
    for (const text of ['foreground', 'muted-foreground', 'heading'])
      expect(
        getContrastRatio(token(text), token(surface)),
        `${text} on ${surface}`
      ).toBeGreaterThanOrEqual(4.5)
})
