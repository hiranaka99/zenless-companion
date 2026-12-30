import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createTestDBStorage } from '@zenless-companion/common/database'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import { DatabaseContext } from '@zenless-companion/zzz/db-ui'
import { type Location, MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeAll, expect, it } from 'vitest'
import { testDatabaseContext } from '../../../../tools/testing/testDatabaseContext'
import Footer from './Footer'
import { SearchField } from './SearchField'

// It compiles on the first import, which can take long on a busy machine.
beforeAll(async () => void (await import('./SearchDialog.js')), 120000)

afterEach(cleanup)

let visit: Location
function Address() {
  visit = useLocation()
  return <output>{visit.pathname}</output>
}

function open() {
  const database = new ZzzDatabase(1, createTestDBStorage())
  database.chars.getOrCreate('Anby')
  database.discs.new({
    setKey: 'SwingJazz',
    rarity: 'S',
    level: 0,
    slotKey: '1',
    mainStatKey: 'hp',
    substats: [],
    location: '',
    lock: false,
    trash: false,
  })
  render(
    <DatabaseContext.Provider value={testDatabaseContext(database)}>
      <MemoryRouter initialEntries={['/plan']}>
        <SearchField />
        <input aria-label="Name" />
        <Address />
      </MemoryRouter>
    </DatabaseContext.Provider>
  )
  return database
}

const field = () =>
  screen.getByRole('button', { name: 'Find an Agent, set or W-Engine' })
const address = () => screen.getByRole('status').textContent
const names = () => screen.queryAllByRole('option').map((o) => o.textContent)

async function search(text: string) {
  const box = await screen.findByRole('combobox')
  fireEvent.change(box, { target: { value: text } })
  return box
}

it.each([
  ['a click', () => fireEvent.click(field())],
  ['/', () => fireEvent.keyDown(document.body, { key: '/' })],
  [
    'Ctrl+K',
    () => fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true }),
  ],
] as const)(
  'opens with %s on the Agents of the player and the pages',
  async (_, use) => {
    open()
    field().focus()
    use()
    expect(
      await screen.findByRole('dialog', {
        name: 'Find an Agent, set or W-Engine',
      })
    ).toBeTruthy()
    expect(names()[0]).toMatch(/^Anby/)
    expect(names().slice(1)).toEqual([
      'Home',
      'Agents',
      'Optimize',
      'Inventory · Discs',
      'W-Engines',
      'Items',
      'Bangboo',
      'Live Farming · Watchlist',
      'Disc Review',
      'Squads',
      'Endgame',
      'Plan',
      'Pulls',
      'Settings',
    ])
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(field())
  }
)

it('leaves / to a text field, and both shortcuts to an open dialog', async () => {
  open()
  const name = screen.getByLabelText('Name')
  expect(fireEvent.keyDown(name, { key: '/' })).toBe(true)
  expect(screen.queryByRole('dialog')).toBeNull()
  fireEvent.keyDown(name, { key: 'k', ctrlKey: true })
  const box = await screen.findByRole('combobox')
  expect(fireEvent.keyDown(box, { key: '/' })).toBe(true)
  expect(screen.getAllByRole('dialog')).toHaveLength(1)
})

it('finds Agents that the player has and those they do not have', async () => {
  open()
  fireEvent.click(field())
  await search('anby')
  // The player's own Agent comes before one with the same name. Only screen
  // readers get the maximum level.
  expect(names()[0]).toBe('AnbyLv. 60')
  expect(screen.getByText('Lv. 60').className).toBe('sr-only')
  const box = await search('soldier 0 anby')
  expect(names()).toEqual(['Soldier 0 - AnbyNot in your account'])
  fireEvent.keyDown(box, { key: 'Enter' })
  expect(address()).toBe('/characters/Soldier0Anby')
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('opens the discs of a set without the filters used before', async () => {
  const database = open()
  const { filterOption } = database.displayDisc.get()
  database.displayDisc.set({
    filterOption: { ...filterOption, rarity: ['B'] },
  })
  const { rarity } = new ZzzDatabase(1, createTestDBStorage()).displayDisc.get()
    .filterOption
  fireEvent.click(field())
  await search('swing')
  fireEvent.click(screen.getByRole('option', { name: /1 in your account/ }))
  expect(address()).toBe('/discs')
  expect(database.displayDisc.get().filterOption).toMatchObject({
    discSetKeys: ['SwingJazz'],
    rarity,
  })
})

it('finds W-Engines and pages, and says when nothing has the name', async () => {
  open()
  fireEvent.click(field())
  await search('steam')
  expect(names()).toEqual(['Steam OvenNot in your account'])
  await search('zzzz')
  expect(names()).toEqual([])
  expect(screen.getByText('Nothing has this name.')).toBeTruthy()
  await search('pull')
  fireEvent.click(screen.getByRole('option', { name: 'Pulls' }))
  expect(address()).toBe('/pulls')
})

it('shows the copies of a W-Engine, whatever was filtered before', async () => {
  const database = open()
  database.displayWengine.set({ rarity: ['B'] })
  fireEvent.click(field())
  await search('steam')
  fireEvent.click(screen.getByRole('option', { name: /^Steam Oven/ }))
  expect(address()).toBe('/wengines')
  expect(visit.state).toEqual({ search: 'Steam Oven' })
  expect(database.displayWengine.get().rarity).toHaveLength(3)
})

it('credits Genshin Optimizer and HoYoverse in the footer', () => {
  render(<Footer />)
  const footer = screen.getByRole('contentinfo').textContent
  expect(footer).toContain('HoYoverse')
  expect(footer).toContain(
    'Built on Genshin Optimizer by frzyc and contributors'
  )
  expect(
    screen.getByRole('link', { name: 'Genshin Optimizer' }).getAttribute('href')
  ).toBe('https://github.com/frzyc/genshin-optimizer')
  expect(screen.getByRole('link', { name: /^Version / })).toBeTruthy()
})
