import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import { beforeEach, expect, it } from 'vitest'
import {
  agentLink,
  agentPage,
  backToRoster,
  openPicker,
  renderPage,
} from './characterTestUtils'
import { addDisc } from './gearTestUtils'

// The browser remembers the view.
beforeEach(() => localStorage.clear())

function roster(...agents: CharacterKey[]) {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  for (const key of agents) db.chars.getOrCreate(key)
  return db
}

async function openAgent(db: ZzzDatabase, key: CharacterKey) {
  const view = renderPage(db, { route: `/characters/${key}` })
  await screen.findByText('Final ATK', {}, { timeout: 60000 })
  return view
}

const nameOrder = () =>
  screen
    .getAllByRole('link', { name: /^Edit / })
    .map((link) => link.ariaLabel?.replace('Edit ', ''))

function typeLevel(value: string) {
  const level = screen.getByRole('spinbutton', { name: 'Level' })
  act(() => level.focus())
  fireEvent.change(level, { target: { value } })
  fireEvent.blur(level)
  return level
}

it('keeps the level and skills when the level is cleared', async () => {
  const db = roster('Anby')
  const before = db.chars.get('Anby')
  renderPage(db, { route: '/characters/Anby' })
  await agentPage('Anby')
  expect(typeLevel('')).toHaveProperty('value', '60')
  expect(typeLevel('0')).toHaveProperty('value', '60')
  expect(db.chars.get('Anby')).toEqual(before)
  expect(screen.queryByRole('alert')).toBeNull()
})

it('says that a lower level lowered the skills, and gives them back', async () => {
  const db = roster('Anby')
  db.chars.set('Anby', { basic: 11, dodge: 4 })
  const before = db.chars.get('Anby')
  renderPage(db, { route: '/characters/Anby' })
  await agentPage('Anby')
  typeLevel('20')
  expect(db.chars.get('Anby')).toMatchObject({ basic: 3, dodge: 3, core: 1 })
  const notice = screen.getByRole('alert')
  expect(notice.textContent).toContain('Level 20 lowered this Agent’s skills.')
  fireEvent.click(within(notice).getByRole('button', { name: 'Undo' }))
  expect(db.chars.get('Anby')).toEqual(before)
  expect(screen.queryByRole('alert')).toBeNull()
})

it('withdraws that Undo once the Agent changes again', async () => {
  const db = roster('Anby')
  renderPage(db, { route: '/characters/Anby' })
  await agentPage('Anby')
  typeLevel('20')
  expect(screen.getByRole('alert')).toBeTruthy()
  act(() => {
    db.chars.set('Anby', { mindscape: 2 })
  })
  expect(screen.queryByRole('alert')).toBeNull()
})

it('goes through the Agents in the order of the table, whatever is edited', async () => {
  // Both ways to sort differ from the order by missing gear.
  const db = roster('Anby', 'Billy', 'Nicole')
  addDisc(db, '1', { location: 'Billy' })
  addDisc(db, '1', { location: 'Anby' })
  addDisc(db, '2', { location: 'Anby' })
  renderPage(db)
  fireEvent.click(screen.getByRole('radio', { name: 'Table' }))
  fireEvent.click(screen.getByRole('button', { name: 'Missing gear' }))
  expect(nameOrder()).toEqual(['Nicole', 'Billy', 'Anby'])
  fireEvent.click(agentLink('Nicole'))
  await agentPage('Nicole')
  const next = () => screen.getByRole('link', { name: /^Next Agent/ })
  expect(next().ariaLabel).toBe('Next Agent: Billy')
  act(() => {
    for (const slot of ['1', '2', '3'] as const)
      addDisc(db, slot, { location: 'Nicole' })
  })
  expect(next().ariaLabel).toBe('Next Agent: Billy')
  await backToRoster()
  expect(
    screen.getByRole('columnheader', { name: 'Missing gear' }).ariaSort
  ).toBe('descending')
  expect(nameOrder()).toEqual(['Billy', 'Anby', 'Nicole'])
})

it('breaks ties by rank and then name in either direction', () => {
  // libs/zzz/stats/Data/Characters/{Anby,Billy,Ellen,Miyabi}.json: rarity
  const db = roster('Billy', 'Miyabi', 'Anby', 'Ellen')
  const order = ['Ellen', 'Miyabi', 'Anby', 'Billy']
  renderPage(db)
  expect(nameOrder()).toEqual(order)
  fireEvent.click(screen.getByRole('button', { name: 'Descending' }))
  expect(nameOrder()).toEqual(order)
})

it('closes Add Agent on Back, and doesn’t open it again behind the new Agent', async () => {
  const { router } = renderPage(roster('Anby'))
  openPicker()
  await act(async () => router.navigate(-1))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(router.state.location.pathname).toBe('/characters')
  openPicker()
  fireEvent.click(screen.getByRole('button', { name: /^Billy\b/ }))
  await agentPage('Billy')
  await act(async () => router.navigate(-1))
  expect(router.state.location.pathname).toBe('/characters')
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('picks the only match with Enter', async () => {
  const { router } = renderPage(roster('Anby'))
  const search = openPicker()
  fireEvent.keyDown(search, { key: 'Enter' })
  expect(screen.getByRole('dialog')).toBeTruthy()
  fireEvent.change(search, { target: { value: 'nicole' } })
  await waitFor(() =>
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(1)
  )
  fireEvent.keyDown(search, { key: 'Enter' })
  await agentPage('Nicole')
  expect(router.state.location.pathname).toBe('/characters/Nicole')
})

it('says which squad and enemy the stats are for', async () => {
  const db = roster('Anby', 'Nicole')
  const { unmount } = await openAgent(db, 'Anby')
  const change = () => screen.getByRole('link', { name: 'Change in Optimize' })
  expect(change().getAttribute('href')).toBe('/optimize/Anby')
  expect(change().parentElement?.textContent).toBe(
    'No teammates · DEF 953 · Not stunned Change in Optimize'
  )
  unmount()
  db.teams.setTeammate('Anby', 'Nicole', 0)
  db.teams.set('Anby', { enemyDef: 800 })
  db.teams.setConditional('Anby', 'enemy', 'isStunned', 'Anby', null, 1)
  await openAgent(db, 'Anby')
  expect(change().parentElement?.textContent).toContain(
    'With Nicole · DEF 800 · Stunned '
  )
})

it('shows what a swap changed until its message is closed', async () => {
  const db = roster('Anby', 'Billy')
  // The main stat of slot 1 is always HP, so more levels only add HP.
  addDisc(db, '1', { id: 'low', level: 0, location: 'Anby' })
  addDisc(db, '1', { id: 'high', level: 15, location: 'Billy' })
  db.charMeta.set('Billy', { keepGear: true })
  await openAgent(db, 'Anby')
  const hp = () => screen.getByText('Final HP').closest('li')!.textContent
  const compared = 'Compared with the gear before your change'
  expect(screen.queryByText(compared)).toBeNull()
  fireEvent.click(
    screen.getByRole('button', { name: 'Swap Drive Disc in slot 1' })
  )
  const swap = within(
    await screen.findByRole('dialog', {
      name: 'Swap Drive Disc in slot 1',
    })
  )
  const theirs = await swap.findByText('Billy')
  const card = theirs.closest('.rounded-lg') as HTMLElement
  expect(within(card).getByText('Protected')).toBeTruthy()
  await act(async () => {
    fireEvent.click(within(card).getAllByRole('button')[0])
  })
  expect(db.chars.get('Anby')?.equippedDiscs[1]).toBe('high')
  expect(await screen.findByText(compared)).toBeTruthy()
  expect(hp()).toMatch(/^\s*Final HP[\d,.]+\+[\d.]+%/)
  await act(async () => {
    fireEvent.click(
      within(screen.getByRole('alert')).getByRole('button', { name: 'Close' })
    )
  })
  expect(screen.queryByText(compared)).toBeNull()
  expect(hp()).toMatch(/^\s*Final HP[\d,.]+$/)
})
