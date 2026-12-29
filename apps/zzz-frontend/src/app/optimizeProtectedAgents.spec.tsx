import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import {
  allDiscSlotKeys,
  type CharacterKey,
  type DiscSlotKey,
} from '@zenless-companion/zzz/consts'
import { initialWengine, ZzzDatabase } from '@zenless-companion/zzz/db'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { SolverWorker } from '../../../../tools/testing/SolverWorker'
import { renderPage } from './characterTestUtils'
import { addDisc } from './gearTestUtils'
import { linkEmptyInventory } from './liveImportTestUtils'
import {
  closeSetting,
  openSetting,
  renderOptimize,
  settingRow,
  settingText,
  setupAnby,
  targetTurboVolt,
} from './optimizeTestUtils'

afterEach(() => vi.unstubAllGlobals())

/** Anby can use free gear, and the gear that Billy and Nicole wear. */
async function openPage(
  prepare?: (database: ZzzDatabase) => void | Promise<void>
) {
  vi.stubGlobal('Worker', SolverWorker)
  const { database } = setupAnby({
    optWengine: true,
    useEquipped: true,
    useEquippedWengine: true,
  })
  targetTurboVolt(database)
  for (const key of ['Billy', 'Nicole', 'Ben'] as const)
    database.chars.getOrCreate(key)
  const addCandidate = (slotKey: DiscSlotKey, location: CharacterKey | '') =>
    addDisc(database, slotKey, {
      setKey:
        slotKey === '5' || slotKey === '6'
          ? 'BloodwingNocturne'
          : 'AstralVoice',
      level: 15,
      substats: [{ key: 'crit_', upgrades: 2 }],
      location,
    })
  for (const slot of allDiscSlotKeys) addCandidate(slot, '')
  addCandidate('1', 'Nicole')
  addCandidate('6', 'Billy')
  for (const location of ['', 'Billy'] as const)
    database.wengines.new({
      ...initialWengine('DemaraBatteryMarkII'),
      location,
    })
  await prepare?.(database)
  const view = await renderOptimize(database)
  const protect = (key: CharacterKey, keepGear = true) =>
    act(() => {
      database.charMeta.set(key, { keepGear })
    })
  const keepsGear = () =>
    database.chars.keys.filter((key) => database.charMeta.get(key).keepGear)
  return { database, protect, keepsGear, ...view }
}

const keepGear = () => openSetting('Keep gear of')
const kept = () => settingText('Keep gear of')
const list = () => screen.getByRole('region', { name: 'Protected agents' })
const switches = () =>
  within(
    within(list()).getByRole('group', { name: 'Keep this Agent’s gear' })
  ).getAllByRole('switch')
const agentsOn = () =>
  switches().map(
    (toggle) =>
      `${(toggle as HTMLButtonElement).labels[0].textContent}: ${
        toggle.getAttribute('aria-checked') === 'true' ? 'on' : 'off'
      }`
  )
const toggle = (name: string) =>
  fireEvent.click(within(list()).getByRole('switch', { name }))
const pressEscape = () =>
  act(async () => {
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
  })

it('changes who is protected from the row that names them, also Agents who wear nothing', async () => {
  const { protect, keepsGear } = await openPage()
  expect(kept()).toBe('Keep gear of Nobody')
  protect('Ben')
  expect(kept()).toBe('Keep gear of 1 Agent Ben')
  await keepGear()
  // Anby wears nothing. Ben doesn't either, but his switch is on.
  expect(agentsOn()).toEqual(['Ben: on', 'Billy: off', 'Nicole: off'])
  toggle('Billy')
  toggle('Ben')
  // Rows don't move or go away under the pointer.
  expect(agentsOn()).toEqual(['Ben: off', 'Billy: on', 'Nicole: off'])
  expect(keepsGear()).toEqual(['Billy'])
  await pressEscape()
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await waitFor(() =>
    expect(document.activeElement).toBe(settingRow('Keep gear of'))
  )
  expect(kept()).toBe('Keep gear of 1 Agent Billy')
  await keepGear()
  expect(agentsOn()).toEqual(['Billy: on', 'Nicole: off'])
  toggle('Billy')
  expect(agentsOn()).toEqual(['Billy: off', 'Nicole: off'])
  expect(kept()).toBe('Keep gear of Nobody')
  toggle('Billy')
  expect(kept()).toBe('Keep gear of 1 Agent Billy')
})

it('updates the counts of the filters right away', async () => {
  const { protect } = await openPage()
  const slot1 = (await openSetting('Main stats')).getByLabelText(
    'Eligible discs by slot'
  )
  expect(slot1.textContent).toMatch(/^Disc 12/)
  protect('Nicole')
  expect(slot1.textContent).toMatch(/^Disc 11/)
  await closeSetting()
  const stun = (await openSetting('W-Engine')).getByRole('button', {
    name: /^Stun,/,
  })
  expect(stun.textContent).toMatch(/2$/)
  protect('Billy')
  expect(stun.textContent).toMatch(/1$/)
  expect(kept()).toBe('Keep gear of 2 Agents Billy, Nicole')
})

const protectSquad = () =>
  fireEvent.click(
    within(list()).getByRole('button', { name: 'Protect this squad' })
  )
const squadMessage = () => within(list()).getByRole('status').textContent

it('protects each member of the current squad once, without a link to the squad', async () => {
  const { database, protect, keepsGear } = await openPage()
  const setTeammate = (key: CharacterKey) =>
    act(async () => {
      database.teams.setTeammate('Anby', key, 0)
      await vi.dynamicImportSettled()
    })
  await setTeammate('Ben')
  protect('Nicole')
  await keepGear()
  expect(squadMessage()).toBe('')
  protectSquad()
  // The Agent being optimized is a member too, and nobody loses protection.
  expect(agentsOn()).toEqual([
    'Anby: on',
    'Ben: on',
    'Billy: off',
    'Nicole: on',
  ])
  expect(squadMessage()).toBe('Every member of this squad is protected.')
  toggle('Nicole')
  await pressEscape()
  expect(keepsGear().sort()).toEqual(['Anby', 'Ben'])

  await setTeammate('Billy')
  expect(keepsGear().sort()).toEqual(['Anby', 'Ben'])
  await keepGear()
  expect(squadMessage()).toBe('')
  expect(agentsOn()).toEqual([
    'Anby: on',
    'Ben: on',
    'Billy: off',
    'Nicole: off',
  ])
})

it('marks the results as previous, or says why a running search stopped', async () => {
  const { database } = await openPage()
  const optimize = () =>
    fireEvent.click(screen.getByRole('button', { name: /^optimize$/i }))
  optimize()
  await screen.findByText(/Best Result:/)
  const previous = () => screen.queryByText(/previous search/i)
  await keepGear()
  // Ben wears nothing, so the search loses nothing.
  act(() => {
    database.charMeta.set('Ben', { keepGear: true })
  })
  expect(previous()).toBeNull()
  toggle('Nicole')
  expect(previous()).toBeTruthy()
  await pressEscape()

  // It never answers, so the search goes on until an edit stops it. The page
  // keeps the worker of the first search, so a new one wouldn't be used.
  vi.spyOn(SolverWorker.prototype, 'postMessage').mockImplementation(() => {})
  onTestFinished(() => {
    vi.restoreAllMocks()
  })
  optimize()
  await screen.findByRole('progressbar')
  await keepGear()
  toggle('Ben')
  expect(screen.queryByText(/^Search stopped/)).toBeNull()
  toggle('Nicole')
  expect(screen.getByText(/^Search stopped/).textContent).toBe(
    'Search stopped because the protected agents changed.'
  )
})

it('can protect the squad while nobody wears gear', async () => {
  const { keepsGear } = await openPage(({ discs, wengines }) => {
    for (const { id } of discs.values) discs.set(id, { location: '' })
    for (const { id } of wengines.values) wengines.set(id, { location: '' })
  })
  await keepGear()
  expect(within(list()).getByText('No agent wears gear.')).toBeTruthy()
  protectSquad()
  expect(agentsOn()).toEqual(['Anby: on'])
  expect(keepsGear()).toEqual(['Anby'])
})

it('says that the squad is protected when a member isn’t in the roster', async () => {
  const { database } = await openPage((database) => {
    database.teams.setTeammate('Anby', 'Ben', 0)
    database.chars.remove('Ben')
  })
  await keepGear()
  expect(squadMessage()).toBe('')
  protectSquad()
  expect(database.charMeta.get('Ben').keepGear).toBe(true)
  expect(squadMessage()).toBe('Every member of this squad is protected.')
})

it('works while Live Import locks the inventory, and shows in the Agent editor', async () => {
  const { database, keepsGear, unmount } = await openPage(linkEmptyInventory)
  expect(database.canEditInventory()).toBe(false)
  await keepGear()
  expect(agentsOn()).toEqual(['Billy: off', 'Nicole: off'])
  toggle('Billy')
  protectSquad()
  expect(agentsOn()).toEqual(['Anby: on', 'Billy: on', 'Nicole: off'])
  toggle('Billy')
  expect(keepsGear()).toEqual(['Anby'])
  unmount()

  renderPage(new ZzzDatabase(1, database.storage))
  fireEvent.click(await screen.findByRole('link', { name: 'Edit Anby' }))
  expect(
    (
      await screen.findByRole(
        'switch',
        { name: 'Keep this Agent’s gear' },
        { timeout: 60000 }
      )
    ).getAttribute('aria-checked')
  ).toBe('true')
}, 120000)
