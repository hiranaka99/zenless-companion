import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import type { ZzzDatabase } from '@zenless-companion/zzz/db'
import { initialWengine, wornGear } from '@zenless-companion/zzz/db'
import PageOptimize from '@zenless-companion/zzz/page-optimize'
import { afterEach, expect, it, vi } from 'vitest'
import { SolverWorker } from '../../../../tools/testing/SolverWorker'
import { addSearchDiscs } from './gearTestUtils'
import {
  openSetupRow,
  optimizeButton,
  renderOptimize,
  setupAnby,
  shownAgent,
  targetTurboVolt,
  testApp,
} from './optimizeTestUtils'
import { stubWide } from './stubPhone'

afterEach(() => vi.unstubAllGlobals())

function setup() {
  vi.stubGlobal('Worker', SolverWorker)
  const { database } = setupAnby({ levelLow: 0 })
  targetTurboVolt(database)
  addSearchDiscs(database)
  database.wengines.new({
    ...initialWengine('DemaraBatteryMarkII'),
    location: 'Anby',
  })
  return database
}

async function renderWide(database: ZzzDatabase) {
  stubWide()
  const app = await testApp()
  render(app(database, <PageOptimize />))
  await shownAgent('Anby')
  await act(async () => {
    await vi.dynamicImportSettled()
  })
  await screen.findByRole('group', { name: 'Search assumes' })
}

const row = (key: string) =>
  document.querySelector<HTMLButtonElement>(
    `#opt-section-${key} button[aria-expanded]`
  )!
/** The first search loads the solver, which can take longer than a second. */
const searchDone = () =>
  screen.findByText(/builds? found/, undefined, { timeout: 15000 })
const defense = () =>
  screen.getByRole<HTMLInputElement>('textbox', { name: 'Enemy DEF' })

it('shows the settings next to the results on wide windows, without tabs', async () => {
  await renderWide(setup())
  expect(screen.queryByRole('tablist')).toBeNull()
  expect(screen.queryByRole('tabpanel')).toBeNull()
  expect(row('enemyStats').textContent).toMatch(/^Enemy/)
  expect(screen.getByRole('heading', { name: 'Your gear now' })).toBeTruthy()
  await waitFor(() => expect(optimizeButton().disabled).toBe(false))
  fireEvent.click(optimizeButton())
  await searchDone()
  expect(row('enemyStats')).toBeTruthy()
})

it('keeps explanations out of the way until requested', async () => {
  await renderWide(setup())
  expect(screen.queryByText(/Compares each disc with/)).toBeNull()
  expect(screen.queryByText(/Shows what a single change/)).toBeNull()
  const help = screen.getByRole('button', { name: 'About saved builds' })
  expect(help.getAttribute('aria-expanded')).toBe('false')
  expect(screen.queryByText(/Save a build from/)).toBeNull()
  fireEvent.click(help)
  expect(help.getAttribute('aria-expanded')).toBe('true')
  expect(screen.getByText(/Save a build from/).id).toBe(
    help.getAttribute('aria-controls')
  )
  fireEvent.click(help)
  expect(screen.queryByText(/Save a build from/)).toBeNull()
})

it('keeps the settings and the results in two tabs on narrow windows', async () => {
  await renderOptimize(setup(), false)
  const [setupTab, builds] = screen.getAllByRole('tab')
  expect(setupTab.ariaSelected).toBe('true')
  expect(
    screen.getByRole('tabpanel', { name: 'Setup' }).contains(row('enemyStats'))
  ).toBe(true)
  await act(async () => {
    fireEvent.click(builds)
    await vi.dynamicImportSettled()
  })
  expect(builds.ariaSelected).toBe('true')
  expect(builds.getAttribute('aria-controls')).toBe(
    screen.getByRole('tabpanel', { name: 'Optimize & Builds' }).id
  )
  expect(optimizeButton()).toBeTruthy()
})

it('says what each setting is set to, and follows edits', async () => {
  const database = setup()
  await renderWide(database)
  expect(row('teammates').textContent).toBe('Squad No teammates No Bangboo')
  expect(row('enemyStats').textContent).toBe(
    'Enemy Your own values Enemy not stunned · DEF 953'
  )
  expect(row('bonusStats').textContent).toBe('Bonus stats None ')
  act(() => {
    database.chars.getOrCreate('Nicole')
    database.teams.setTeammate('Anby', 'Nicole', 0)
    database.teams.setBangboo('Anby', 'Snap')
    database.teams.setConditional('Anby', 'enemy', 'isStunned', 'Anby', null, 1)
    const atk = { q: 'atk', qt: 'combat' } as const
    database.teams.setBonusStat('Anby', atk, 250, false)
    database.teams.setBonusStat('Anby', { q: 'pen', qt: 'combat' }, 9, true)
  })
  await waitFor(() =>
    expect(row('teammates').textContent).toBe('Squad Nicole Snap')
  )
  expect(row('enemyStats').textContent).toBe(
    'Enemy Your own values Enemy stunned · DEF 953'
  )
  expect(row('bonusStats').textContent).toMatch(/ATK.* \+250 1 turned off$/)
})

it('saves a field that closing the editor takes away, and goes back to the row', async () => {
  const database = setup()
  await renderWide(database)
  row('enemyStats').focus()
  const editor = openSetupRow('enemyStats')
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole('dialog', { name: 'Enemy' })
    )
  )
  defense().focus()
  fireEvent.change(defense(), { target: { value: '700' } })
  fireEvent.click(editor.getByRole('button', { name: 'Close' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await waitFor(() => expect(document.activeElement).toBe(row('enemyStats')))
  expect(database.teams.get('Anby')!.enemyDef).toBe(700)
  expect(row('enemyStats').textContent).toContain('DEF 700')
})

it('opens the setting that a search assumes something about', async () => {
  await renderWide(setup())
  const assumed = within(screen.getByRole('group', { name: 'Search assumes' }))
  fireEvent.click(assumed.getByRole('button', { name: 'Enemy not stunned' }))
  expect(await screen.findByRole('dialog', { name: 'Enemy' })).toBeTruthy()
})

it('searches with Ctrl+Enter from an open editor, but not behind a picker', async () => {
  const database = setup()
  const saved = vi.fn()
  database.generatedBuildList.followAny(saved)
  await renderWide(database)
  const search = () =>
    fireEvent.keyDown(document.activeElement!, { key: 'Enter', ctrlKey: true })

  fireEvent.click(screen.getByRole('button', { name: 'Change Agent' }))
  const picker = await screen.findByRole('dialog', { name: 'Select Agent' })
  search()
  expect(screen.getByRole('dialog', { name: 'Select Agent' })).toBe(picker)
  expect(screen.queryByText(/builds? found/)).toBeNull()
  expect(saved).not.toHaveBeenCalled()
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

  openSetupRow('enemyStats')
  defense().focus()
  fireEvent.change(defense(), { target: { value: '500' } })
  search()
  // The editor would cover the results.
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(database.teams.get('Anby')!.enemyDef).toBe(500)
  await searchDone()
  expect(screen.queryByText(/^Search stopped/)).toBeNull()
})

it('defers covered build scores until the desktop editor closes', async () => {
  const database = setup()
  database.generatedBuildList.saveBuild({
    agent: 'Anby',
    name: 'Mine',
    gear: wornGear(database.chars.get('Anby')!),
  })
  await renderWide(database)
  const saved = () => screen.getByRole('group', { name: 'Mine' }).textContent
  const before = saved()
  const editor = openSetupRow('enemyStats')
  fireEvent.change(defense(), { target: { value: '700' } })
  fireEvent.blur(defense())
  expect(row('enemyStats').textContent).toContain('DEF 700')
  expect(saved()).toBe(before)
  fireEvent.click(editor.getByRole('button', { name: 'Close' }))
  await waitFor(() => expect(saved()).not.toBe(before))
})
