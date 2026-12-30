import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import { allCharacterKeys } from '@zenless-companion/zzz/consts'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import {
  agentLink,
  agentPage,
  backToRoster,
  openPicker,
  queryAgentLink,
  renderPage,
} from './characterTestUtils'

function filterBy(label: string) {
  fireEvent.click(
    screen.getByRole('button', {
      name: new RegExp(`^${label}, \\d+`),
      pressed: false,
    })
  )
}

function sortAscendingBy(name: string) {
  fireEvent.click(screen.getByRole('button', { name: 'Level' }))
  fireEvent.click(screen.getByRole('menuitem', { name }))
  fireEvent.click(screen.getByRole('button', { name: 'Descending' }))
  expect(screen.getByRole('button', { name })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Ascending' })).toBeTruthy()
}

function filteredRoster() {
  const storage = createTestSandboxStorage()
  const database = new ZzzDatabase(1, storage)
  database.chars.getOrCreate('Anby')
  database.chars.set('Anby', { mindscape: 2 })
  const view = renderPage(database)
  // Shipped agent data in libs/zzz/stats/Data/Characters/Anby.json.
  filterBy('Electric')
  filterBy('Stun')
  filterBy('Rank A')
  sortAscendingBy('Name')
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Anb' } })
  return { database, storage, view }
}

function expectFreshPicker(ownedCount: number) {
  expect(openPicker()).toHaveProperty('value', '')
  expect(screen.getByRole('button', { name: 'Level' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Descending' })).toBeTruthy()
  expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(
    allCharacterKeys.length - ownedCount
  )
  expect(screen.queryByRole('heading', { name: 'Anby' })).toBeNull()
}

function narrowPickerToNicole() {
  const search = openPicker()
  fireEvent.change(search, { target: { value: 'Nicole' } })
  // See libs/zzz/stats/Data/Characters/Nicole.json.
  filterBy('Support')
  filterBy('Ether')
  sortAscendingBy('Rarity')
  return search
}

function expectRoster(query: string) {
  expect(screen.getByRole('textbox')).toHaveProperty('value', query)
  expect(screen.getByRole('button', { name: 'Name' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Ascending' })).toBeTruthy()
  expect(agentLink('Anby')).toBeTruthy()
  expect(queryAgentLink('Nicole')).toBeNull()
}

// The file's first test also pays for the first render of the roster and picker.
// That takes 0.6 s on its own, and took 3.6 s next to the other suites.
it('offers every missing agent from a filtered, sorted roster', async () => {
  filteredRoster()
  expectFreshPicker(1)
  expect(document.activeElement).toBe(await screen.findByRole('textbox'))
})

it('keeps the active filters and sort local to each database', () => {
  const { storage, view } = filteredRoster()
  view.unmount()
  const other = new ZzzDatabase(2, createTestSandboxStorage())
  other.chars.getOrCreate('Nicole')
  const otherView = renderPage(other)
  expect(agentLink('Nicole')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Level' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Descending' })).toBeTruthy()
  otherView.unmount()
  renderPage(new ZzzDatabase(1, storage))
  expectRoster('')
})

it.each(['Close', 'Escape', 'backdrop'])(
  'discards the picker on %s and keeps the saved roster across reloads',
  async (exit) => {
    const { database, storage, view } = filteredRoster()
    const saved = database.displayCharacter.get()
    const search = narrowPickerToNicole()
    expect(database.displayCharacter.getStorage()).toEqual(saved)
    if (exit === 'Close')
      fireEvent.click(screen.getByRole('button', { name: /^Close/ }))
    else if (exit === 'Escape') fireEvent.keyDown(search, { key: 'Escape' })
    else {
      // Radix starts to listen for a press outside in the next task.
      await act(() => new Promise((resolve) => setTimeout(resolve)))
      const backdrop = document.querySelector('[data-slot="dialog-overlay"]')!
      fireEvent.pointerDown(backdrop, { button: 0 })
      fireEvent.click(backdrop)
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    }
    expectRoster('Anb')
    expectFreshPicker(1)
    view.unmount()
    const reloaded = new ZzzDatabase(1, storage)
    renderPage(reloaded)
    expect(reloaded.displayCharacter.get()).toEqual(saved)
    expectRoster('')
  }
)

it('opens the page of a new agent once without relaxing the roster and forgets the picker query', async () => {
  const { database, storage, view } = filteredRoster()
  const saved = database.displayCharacter.get()
  const owned = database.chars.get('Anby')
  narrowPickerToNicole()
  expect(database.displayCharacter.getStorage()).toEqual(saved)
  fireEvent.click(screen.getByRole('button', { name: /Nicole/ }))
  await agentPage('Nicole')
  await screen.findByRole('group', { name: 'Skills' }, { timeout: 60000 })
  expect(database.chars.keys).toEqual(['Anby', 'Nicole'])
  expect(database.chars.get('Anby')).toEqual(owned)
  await backToRoster()
  expectRoster('Anb')
  expectFreshPicker(2)
  view.unmount()
  const reloaded = new ZzzDatabase(1, storage)
  renderPage(reloaded)
  expect(reloaded.displayCharacter.get()).toEqual(saved)
  expect(reloaded.chars.keys).toEqual(['Anby', 'Nicole'])
  expectRoster('')
})
