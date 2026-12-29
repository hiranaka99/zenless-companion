import { act, fireEvent, screen, within } from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import {
  agentPage,
  backToRoster,
  openPicker,
  renderPage,
} from './characterTestUtils'

async function selectAgent(name: string) {
  fireEvent.change(openPicker(), { target: { value: name } })
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('heading', { name })
  )
  await agentPage(name)
}

it('announces an addition hidden by search and keeps the saved agent when the notice is left alone', async () => {
  const storage = createTestSandboxStorage()
  const db = new ZzzDatabase(1, storage)
  db.chars.getOrCreate('Anby')
  const page = renderPage(db)
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Anb' } })
  // Shipped display name in dm-localization/assets/locales/en/charNames_gen.json.
  await selectAgent('Orphie & Magus')
  await backToRoster()
  expect(screen.getByRole('alert').textContent).toContain(
    'Added Orphie & Magus. Your search or filters hide this Agent.'
  )
  expect(screen.getByRole('textbox')).toHaveProperty('value', 'Anb')
  expect(screen.getByRole('status').textContent).toBe('1 of 2 Agents')
  expect(screen.queryByRole('link', { name: 'Edit Orphie & Magus' })).toBeNull()
  page.unmount()
  renderPage(new ZzzDatabase(1, storage))
  expect(screen.getByRole('link', { name: 'Edit Orphie & Magus' })).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('offers one Clear all for a hidden addition, revealing the saved agent in the original sort order', async () => {
  const storage = createTestSandboxStorage()
  const db = new ZzzDatabase(1, storage)
  db.chars.getOrCreate('Anby')
  // Shipped specialty and attribute in libs/zzz/stats/Data/Characters/{Anby,Nicole}.json.
  db.displayCharacter.set({
    specialtyType: ['stun'],
    attribute: ['electric'],
    sortType: 'name',
    ascending: true,
  })
  renderPage(db)
  await selectAgent('Nicole')
  const saved = new ZzzDatabase(1, storage).chars.get('Nicole')
  expect(saved).toBeDefined()
  await backToRoster()
  const notice = screen.getByRole('alert')
  expect(notice.textContent).toContain('Added Nicole')
  expect(screen.getByRole('status').textContent).toBe('1 of 2 Agents')
  const clear = screen.getByRole('button', { name: 'Clear all' })
  expect(within(notice).getByRole('button', { name: 'Clear all' })).toBe(clear)
  await act(async () => {
    fireEvent.click(clear)
  })
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByRole('status').textContent).toBe('2 Agents')
  expect(screen.getByRole('button', { name: 'Name' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Ascending' })).toBeTruthy()
  expect(screen.getAllByRole('link', { name: /^Edit / })).toEqual([
    screen.getByRole('link', { name: 'Edit Anby' }),
    screen.getByRole('link', { name: 'Edit Nicole' }),
  ])
  expect(new ZzzDatabase(1, storage).chars.get('Nicole')).toEqual(saved)
})

it('does not repeat a previous addition after canceling Add or opening the now owned agent', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  db.chars.getOrCreate('Anby')
  renderPage(db)
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Anb' } })
  async function closeEditor() {
    await selectAgent('Nicole')
    await backToRoster()
  }
  await closeEditor()
  expect(screen.getByRole('alert').textContent).toContain('Added Nicole')
  const picker = openPicker()
  await act(async () => {
    fireEvent.keyDown(picker, { key: 'Escape' })
  })
  expect(screen.queryByRole('alert')).toBeNull()
  await closeEditor()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByRole('status').textContent).toBe('1 of 2 Agents')
})

it('never announces an already visible addition when the player later changes the search', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  db.chars.getOrCreate('Anby')
  renderPage(db)
  const search = screen.getByRole('textbox')
  fireEvent.change(search, { target: { value: 'Nic' } })
  await selectAgent('Nicole')
  await backToRoster()
  expect(screen.getByRole('link', { name: 'Edit Nicole' })).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Anb' } })
  expect(screen.queryByRole('alert')).toBeNull()
})

it('dismisses the notice without clearing a no-match query or removing its recovery action', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  db.chars.getOrCreate('Anby')
  renderPage(db)
  const search = screen.getByRole('textbox')
  fireEvent.change(search, { target: { value: 'no matches' } })
  await selectAgent('Nicole')
  await backToRoster()
  const notice = within(screen.getByRole('alert'))
  expect(screen.getByRole('button', { name: 'Clear all' })).toBeTruthy()
  fireEvent.click(notice.getByRole('button', { name: 'Close' }))
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByRole('textbox')).toHaveProperty('value', 'no matches')
  expect(screen.getByRole('status').textContent).toBe('0 of 2 Agents')
  expect(screen.getByRole('button', { name: 'Clear all' })).toBeTruthy()
})

it('clears the notice when a filter changes even if search still hides the agent', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  db.chars.getOrCreate('Anby')
  // Shipped specialty in libs/zzz/stats/Data/Characters/Anby.json.
  db.displayCharacter.set({ specialtyType: ['stun'] })
  renderPage(db)
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Anb' } })
  await selectAgent('Nicole')
  await backToRoster()
  expect(screen.getByRole('alert').textContent).toContain('Added Nicole')
  await act(async () => {
    fireEvent.click(
      screen.getByRole('button', { name: 'Remove filter for Stun' })
    )
  })
  expect(screen.getByRole('status').textContent).toBe('1 of 2 Agents')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByRole('button', { name: 'Clear all' })).toBeTruthy()
})

it('does not announce an addition deleted before leaving the editor', async () => {
  const storage = createTestSandboxStorage()
  const db = new ZzzDatabase(1, storage)
  db.chars.getOrCreate('Anby')
  renderPage(db)
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Anb' } })
  await selectAgent('Nicole')
  const remove = await screen.findByRole(
    'button',
    { name: 'Delete Agent' },
    { timeout: 60000 }
  )
  await act(async () => {
    fireEvent.click(remove)
  })
  const confirmation = within(screen.getByRole('alertdialog'))
  await act(async () => {
    fireEvent.click(confirmation.getByRole('button', { name: 'Delete' }))
  })
  expect(screen.getByRole('status').textContent).toBe('1 Agent')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(new ZzzDatabase(1, storage).chars.keys).toEqual(['Anby'])
})
