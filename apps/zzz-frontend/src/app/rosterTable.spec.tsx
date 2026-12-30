import { act, fireEvent, screen, within } from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import { wengineThumbnail } from '@zenless-companion/zzz/assets/wengines'
import { initialWengine, ZzzDatabase } from '@zenless-companion/zzz/db'
import {
  agentLink,
  agentPage,
  backToRoster,
  renderPage,
} from './characterTestUtils'
import { addDisc } from './gearTestUtils'

beforeEach(() => localStorage.removeItem('zzzAgentsView'))

function threeAgents() {
  const storage = createTestSandboxStorage()
  const db = new ZzzDatabase(1, storage)
  for (const key of ['Anby', 'Billy', 'Nicole'] as const)
    db.chars.getOrCreate(key)
  db.chars.set('Anby', { level: 60, core: 0, mindscape: 1 })
  db.chars.set('Billy', { level: 40, core: 3, mindscape: 3 })
  db.chars.set('Nicole', { level: 50, core: 1, mindscape: 2 })
  for (const slot of ['1', '2', '3', '4', '6'] as const)
    addDisc(db, slot, { setKey: 'SwingJazz', location: 'Anby' })
  db.wengines.new({ ...initialWengine('TheBrimstone'), location: 'Anby' })
  db.wengines.new({ ...initialWengine('SteamOven'), location: 'Nicole' })
  return { db, storage }
}

const showTable = () =>
  fireEvent.click(screen.getByRole('radio', { name: 'Table' }))
const rows = () => screen.getAllByRole('row').slice(1)
const order = () =>
  rows().map((row) =>
    within(row).getByRole('link').ariaLabel?.replace('Edit ', '')
  )
const header = (name: string) => screen.getByRole('columnheader', { name })
const sortBy = (name: string) =>
  fireEvent.click(within(header(name)).getByRole('button'))

it('pages the whole sorted roster and returns to a later row', async () => {
  let loadMore: () => void
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(
        private report: (entries: { isIntersecting: boolean }[]) => void
      ) {}
      observe() {
        loadMore = () => this.report([{ isIntersecting: true }])
      }
      disconnect() {}
    }
  )
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  // English display names in dm-localization/assets/locales/en/charNames_gen.json.
  const agents = [
    'Anby',
    'Anton',
    'Billy',
    'Nicole',
    'Pulchra',
    'Qingyi',
    'Rina',
  ] as const
  for (const key of agents) {
    db.chars.getOrCreate(key)
    db.chars.set(key, { core: 0 })
  }
  db.chars.set('Rina', { core: 3 })
  db.displayCharacter.set({ sortType: 'name', ascending: true })
  renderPage(db, { width: 320 })
  showTable()
  expect(screen.getByRole('status').textContent).toBe('7 Agents')
  expect(order()).toEqual(agents.slice(0, 6))
  sortBy('Core')
  expect(order()).toEqual(['Rina', ...agents.slice(0, 5)])
  // Only the name sort persists on return, putting Rina past the first batch.
  fireEvent.click(agentLink('Rina'))
  await agentPage('Rina')
  await backToRoster()
  expect(document.activeElement).toBe(agentLink('Rina'))
  const search = screen.getByRole('textbox')
  fireEvent.change(search, { target: { value: 'Rina' } })
  expect(order()).toEqual(['Rina'])
  fireEvent.change(search, { target: { value: '' } })
  expect(order()).toEqual(agents.slice(0, 6))
  act(() => loadMore())
  expect(order()).toEqual(agents)
})

it('compares levels, skills and gear in a table and leaves out what is missing', () => {
  renderPage(threeAgents().db)
  showTable()
  const cells = (name: string) =>
    within(agentLink(name).closest('tr')!)
      .getAllByRole('cell')
      .map((cell) => cell.textContent)
  const anby = cells('Anby')
  expect(anby.slice(0, 3)).toEqual(['60', 'M1', '0'])
  expect(anby.slice(-3)).toEqual(['The Brimstone', '4 Swing Jazz', 'Disc 5'])
  expect(cells('Billy').slice(-3)).toEqual(['', '', 'W-Engine, all discs'])
  expect(cells('Nicole').slice(-3)).toEqual(['Steam Oven', '', 'All discs'])
})

it('sorts by any column in both directions, with empty cells last', () => {
  const { db } = threeAgents()
  const saved = db.displayCharacter.get()
  renderPage(db)
  showTable()
  expect(order()).toEqual(['Anby', 'Nicole', 'Billy'])
  expect(header('Level').ariaSort).toBe('descending')
  sortBy('Core')
  expect(order()).toEqual(['Billy', 'Nicole', 'Anby'])
  expect(header('Core').ariaSort).toBe('descending')
  expect(header('Level').ariaSort).toBeNull()
  sortBy('Core')
  expect(order()).toEqual(['Anby', 'Nicole', 'Billy'])
  sortBy('W-Engine')
  expect(order()).toEqual(['Nicole', 'Anby', 'Billy'])
  sortBy('W-Engine')
  expect(order()).toEqual(['Anby', 'Nicole', 'Billy'])
  sortBy('Missing gear')
  expect(order()).toEqual(['Billy', 'Nicole', 'Anby'])
  expect(db.displayCharacter.get()).toEqual(saved)
})

it('saves the sort by name for the portraits too', () => {
  const { db, storage } = threeAgents()
  renderPage(db)
  showTable()
  sortBy('Agent')
  expect(order()).toEqual(['Anby', 'Billy', 'Nicole'])
  expect(new ZzzDatabase(1, storage).displayCharacter.get()).toMatchObject({
    sortType: 'name',
    ascending: true,
  })
  fireEvent.click(screen.getByRole('radio', { name: 'Portraits' }))
  expect(screen.queryByRole('table')).toBeNull()
  expect(screen.getByRole('button', { name: 'Name' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Ascending' })).toBeTruthy()
})

it('remembers the view in this browser and keeps search and filters in it', () => {
  const { db, storage } = threeAgents()
  const view = renderPage(db)
  expect(screen.queryByRole('table')).toBeNull()
  showTable()
  // A second press must not leave the page without a view.
  showTable()
  view.unmount()
  renderPage(new ZzzDatabase(1, storage))
  expect(
    screen.getByRole('radio', { name: 'Table', checked: true })
  ).toBeTruthy()
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'bil' } })
  expect(order()).toEqual(['Billy'])
})

it('shows the roster if the browser blocks its storage', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new DOMException('blocked', 'SecurityError')
  })
  onTestFinished(() => {
    vi.restoreAllMocks()
  })
  renderPage(threeAgents().db)
  expect(agentLink('Anby')).toBeTruthy()
})

it('shows the gear an Agent has below their portrait', () => {
  const { db } = threeAgents()
  renderPage(db)
  const marks = () =>
    [...agentLink('Anby').querySelectorAll('[data-mark]')].map(
      (mark) => mark.getAttribute('src') ?? mark.getAttribute('data-mark')
    )
  const disc = discDefIcon('SwingJazz')
  expect(marks()).toEqual([
    wengineThumbnail('TheBrimstone'),
    disc,
    disc,
    disc,
    disc,
    'hollow',
    disc,
  ])
  expect(
    screen.getByRole('link', {
      name: 'Edit Anby',
      description: /W-Engine equipped\. 5 of 6 Drive Discs equipped\.$/,
    })
  ).toBeTruthy()
  act(() => {
    db.wengines.set(db.chars.get('Anby')!.equippedWengine!, { location: '' })
  })
  expect(marks()[0]).toBe('hollow')
})
