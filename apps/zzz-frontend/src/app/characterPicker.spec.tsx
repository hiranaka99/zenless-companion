import { fireEvent, screen } from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import { allCharacterKeys } from '@zenless-companion/zzz/consts'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import { renderPage } from './characterTestUtils'

const total = allCharacterKeys.length

function openPicker(
  database = new ZzzDatabase(1, createTestSandboxStorage()),
  width = 1440
) {
  renderPage(database, { width })
  fireEvent.click(screen.getByRole('button', { name: 'Add Agent' }))
  return screen.getByRole<HTMLInputElement>('textbox', {
    name: 'Agent name',
  })
}

it('counts available agents even on an empty roster', () => {
  const search = openPicker()
  expect(screen.queryByText('New')).toBeNull()
  const status = screen.getByRole('status')
  expect(status.textContent).toBe(`${total} Agents`)
  // Shipped English labels and libs/zzz/stats/Data/Characters/Soldier{0Anby,11}.json
  fireEvent.change(search, { target: { value: 'Soldier' } })
  expect(status.textContent).toBe(`2 of ${total} Agents`)
  expect(screen.getByRole('button', { name: 'Attack, 2' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Fire, 1' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Electric, 1' })).toBeTruthy()
})

it('tallies alternatives against the other filters and removes only the chosen criterion', () => {
  const search = openPicker()
  fireEvent.change(search, { target: { value: 'Soldier' } })
  fireEvent.click(screen.getByRole('button', { name: 'Attack, 2' }))
  fireEvent.click(screen.getByRole('button', { name: 'Electric, 1' }))
  const status = screen.getByRole('status')
  expect(status.textContent).toBe(`1 of ${total} Agents`)
  expect(
    screen.getByRole('button', { name: 'Fire, 1', pressed: false })
  ).toBeTruthy()
  expect(
    screen.getByRole('button', { name: 'Attack, 1', pressed: true })
  ).toBeTruthy()
  // libs/zzz/stats/Data/Characters/{Anby,Soldier0Anby}.json
  fireEvent.change(search, { target: { value: 'Anby' } })
  expect(
    screen.getByRole('button', { name: 'Stun, 1', pressed: false })
  ).toBeTruthy()
  expect(
    screen.getByRole('button', { name: 'Electric, 1', pressed: true })
  ).toBeTruthy()
  fireEvent.click(
    screen.getByRole('button', { name: 'Remove filter for Attack' })
  )
  expect(document.activeElement).toBe(search)
  expect(search.value).toBe('Anby')
  expect(status.textContent).toBe(`2 of ${total} Agents`)
  fireEvent.click(
    screen.getByRole('button', { name: 'Remove filter for Electric' })
  )
  fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))
  expect(search.value).toBe('')
  expect(status.textContent).toBe(`${total} Agents`)
})

it('explains no matches and resets only picker criteria, preserving sort and the roster', () => {
  const storage = createTestSandboxStorage()
  const database = new ZzzDatabase(1, storage)
  database.chars.getOrCreate('Anby')
  database.displayCharacter.set({ specialtyType: ['stun'], sortType: 'rarity' })
  const saved = database.displayCharacter.get()
  const search = openPicker(database)
  fireEvent.change(search, { target: { value: 'Soldier' } })
  fireEvent.click(screen.getByRole('button', { name: 'Attack, 2' }))
  fireEvent.click(screen.getByRole('button', { name: 'Fire, 1' }))
  fireEvent.click(screen.getByRole('button', { name: 'Level' }))
  fireEvent.click(screen.getByRole('menuitem', { name: 'Name' }))
  fireEvent.click(screen.getByRole('button', { name: 'Descending' }))
  expect(screen.getByRole('button', { name: 'Clear all' })).toBeTruthy()
  fireEvent.change(search, { target: { value: 'Anby' } })
  const status = screen.getByRole('status')
  expect(status.textContent).toBe(`0 of ${total - 1} Agents`)
  const message = 'No Agents match your search or filters'
  expect(screen.getByRole('heading', { name: message })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Clear all' }))
  expect(search.value).toBe('')
  expect(document.activeElement).toBe(search)
  expect(screen.queryByText(message)).toBeNull()
  expect(screen.queryByRole('button', { name: /^Remove filter/ })).toBeNull()
  expect(status.textContent).toBe(`${total - 1} Agents`)
  expect(screen.getByRole('button', { name: 'Name' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Ascending' })).toBeTruthy()
  fireEvent.keyDown(search, { key: 'Escape' })
  expect(screen.getByRole('button', { name: 'Rarity' })).toBeTruthy()
  const reloaded = new ZzzDatabase(1, storage)
  expect(reloaded.chars.keys).toEqual(['Anby'])
  expect(reloaded.displayCharacter.get()).toEqual(saved)
})

it('offers only the Agents that the player does not own', () => {
  const storage = createTestSandboxStorage()
  const database = new ZzzDatabase(1, storage)
  database.chars.getOrCreate('Soldier0Anby')
  const search = openPicker(database, 320)
  const status = screen.getByRole('status')
  expect(status.textContent).toBe(`${total - 1} Agents`)
  fireEvent.change(search, { target: { value: 'Anby' } })
  expect(status.textContent).toBe(`1 of ${total - 1} Agents`)
  expect(screen.getByRole('button', { name: /^Anby/ })).toBeTruthy()
  expect(screen.queryByRole('button', { name: /Soldier 0/ })).toBeNull()
})

it('says so when the player has every Agent', () => {
  const database = new ZzzDatabase(1, createTestSandboxStorage())
  for (const key of allCharacterKeys) database.chars.getOrCreate(key)
  openPicker(database)
  expect(screen.getByText('You have every Agent')).toBeTruthy()
  expect(
    screen.queryByText('No Agents match your search or filters')
  ).toBeNull()
})
