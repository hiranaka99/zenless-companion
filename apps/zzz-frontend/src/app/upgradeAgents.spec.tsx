import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import type { CharacterKey, DiscSlotKey } from '@zenless-companion/zzz/consts'
import {
  type ICachedDisc,
  initialWengine,
  type OptConfig,
  ZzzDatabase,
} from '@zenless-companion/zzz/db'
import PageDiscs from '@zenless-companion/zzz/page-discs'
import PageOptimize from '@zenless-companion/zzz/page-optimize'
import { Route, Routes } from 'react-router-dom'
import { afterEach, beforeAll, expect, it, onTestFinished, vi } from 'vitest'
import { heavyStriker } from './enemyPickerTestUtils'
import { addDisc } from './gearTestUtils'
import { linkEmptyInventory } from './liveImportTestUtils'
import {
  upgradeRows as optimizeRows,
  renderOptimize,
  testApp,
  upgradesChecked,
} from './optimizeTestUtils'

const waitOptions = { timeout: 30000 }

/** Every row, after the name of the Agent it is listed for */
const upgradeRows = () =>
  screen
    .getAllByRole('list', { name: 'Discs by average gain' })
    .flatMap((list) => {
      const agent = list.closest('section')!.querySelector('h3')!.textContent
      return within(list)
        .getAllByRole('listitem')
        .map((row) => `${agent}, ${row.textContent}`)
    })

/** Agents with a W-Engine and their own squad, whose search allows any disc. */
function setup(...agents: CharacterKey[]) {
  const database = new ZzzDatabase(1, createTestSandboxStorage())
  for (const key of agents) {
    database.chars.getOrCreate(key)
    database.wengines.new({
      ...initialWengine('DemaraBatteryMarkII'),
      location: key,
    })
    database.teams.getOrCreate(key)
    database.teams.setTeammateOptConfigId(key, key, database.optConfigs.new())
  }
  const add = (slotKey: DiscSlotKey, change?: Partial<ICachedDisc>) =>
    addDisc(database, slotKey, change)
  return { database, add }
}

async function renderDiscs(database: ZzzDatabase) {
  // Room for every disc, as the page only mounts the cards near the window.
  vi.stubGlobal('innerHeight', 3000)
  const app = await testApp()
  const pages = (
    <Routes>
      <Route path="/discs" element={<PageDiscs />} />
      <Route path="/optimize/*" element={<PageOptimize />} />
    </Routes>
  )
  return render(app(database, pages, '/discs'))
}

const select = (slot: DiscSlotKey) =>
  fireEvent.click(
    screen.getByRole('checkbox', {
      name: new RegExp(`Swing Jazz Slot ${slot}`),
    })
  )

async function openCheck(...slots: DiscSlotKey[]) {
  fireEvent.click(screen.getByRole('button', { name: 'Select discs' }))
  slots.forEach(select)
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Upgrade candidates' }))
    await vi.dynamicImportSettled()
  })
  return screen.findByRole('dialog', { name: 'Upgrade candidates' })
}

// The first check imports the calculator. On a busy machine that takes seconds,
// so keep it out of the first test's time limit.
beforeAll(async () => {
  const { database, add } = setup('Anby')
  add('2')
  const { unmount } = await renderDiscs(database)
  await openCheck('2')
  await upgradesChecked(/^1 disc checked/)
  unmount()
}, 60000)

afterEach(() => vi.unstubAllGlobals())

it('finds an Ice disc upgrade for a DMG Bonus target without a saved attribute', async () => {
  const { database, add } = setup('Ellen')
  database.wengines.set(database.wengines.keys[0], {
    ...initialWengine('DeepSeaVisitor'),
    location: 'Ellen',
  })
  database.teams.setTargetHit('Ellen', {
    sheet: 'stat',
    name: 'dmg_',
    dim: 'final',
  })
  add('5', { mainStatKey: 'ice_dmg_', level: 15 })
  await renderDiscs(database)
  await openCheck('5')
  await upgradesChecked(/^1 disc checked for 1 agent/)
  expect(row('Ellen, Slot 5')).toMatch(/Ice DMG Bonus 30\.0%/)
})

it('checks the selected discs against every Agent, and starts with the one who gains most', async () => {
  // Their recommended targets are hits that scale with ATK.
  const { database, add } = setup('Miyabi', 'Billy')
  add('2', { level: 15 })
  add('4', { mainStatKey: 'atk_' })
  add('1')
  await renderDiscs(database)
  await openCheck('2', '4')
  await upgradesChecked(/^2 discs checked for 2 agents\./)
  const list = upgradeRows()
  expect(list).toHaveLength(4)
  for (const row of ['Miyabi, Slot 2', 'Miyabi, Slot 4', 'Billy, Slot 2'])
    expect(list.filter((text) => text.includes(row))).toHaveLength(1)
  const gains = new Map<string, number[]>()
  for (const row of list) {
    const agent = row.split(',')[0]
    const gain = Number(row.match(/(?:Gain|Average gain)\+([\d.]+)%/)![1])
    gains.set(agent, [...(gains.get(agent) ?? []), gain])
  }
  expect(gains.size).toBe(2)
  const descending = (values: number[]) =>
    expect(values).toEqual([...values].sort((a, b) => b - a))
  gains.forEach(descending)
  expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(2)
  descending([...gains.values()].map(([best]) => best))
})

const saved = (database: ZzzDatabase) =>
  JSON.stringify(database.storage.entries)
const row = (name: string) => {
  const found = upgradeRows().filter((text) => text.includes(name))
  expect(found).toHaveLength(1)
  return found[0]
}
const note = () =>
  screen.getByRole('group', { name: 'Agents left out' }).textContent
const nothingToCompare = 'No eligible discs · '
/** The numbers of a row, without who and what they are for */
const numbers = (text: string) =>
  text.match(/(Gain|Average gain|Best case)\+.*%/)![0]

const agents = ['Anby', 'Billy', 'Miyabi', 'Nicole', 'Yanagi'] as const

it('shows the same fourth-stat range and best stat in Inventory and Optimize', async () => {
  const { database, add } = setup('Anby')
  database.teams.setTargetHit('Anby', {
    sheet: 'stat',
    name: 'pen',
    dim: 'final',
  })
  add('1', {
    substats: [
      { key: 'atk', upgrades: 1 },
      { key: 'atk_', upgrades: 1 },
      { key: 'crit_', upgrades: 1 },
    ],
  })
  const view = await renderDiscs(database)
  await openCheck('1')
  await upgradesChecked(/^1 disc checked for 1 agent/)
  const range = /0%–100% upgrade chance at max level.*Best fourth substat · PEN/
  expect(upgradeRows()[0]).toMatch(range)
  view.unmount()
  database.dbMeta.set({ optCharKey: 'Anby' })
  await renderOptimize(database)
  fireEvent.click(screen.getByRole('button', { name: 'Upgrade candidates' }))
  await upgradesChecked(/^1 disc checked/)
  expect(optimizeRows()[0]).toMatch(range)
})

it('shows the same numbers as each Agent’s Optimize page, and writes nothing', async () => {
  const { database, add } = setup(...agents)
  const { teams } = database
  // Each with their own target, squad, enemy, settings and gear
  teams.setTargetHit('Anby', {
    sheet: 'Anby',
    name: 'BasicAttackTurboVolt_0',
    dim: 'dazeBuildup',
  })
  teams.setTeammate('Billy', 'Nicole', 0)
  teams.set('Billy', { enemyDef: 500, enemyStunMultiplier: 200 })
  teams.setTargetSettings('Miyabi', { critMode: 'crit' })
  for (const slot of ['1', '2', '3', '5'] as const)
    add(slot, { level: 15, location: 'Billy', setKey: 'PufferElectro' })
  add('5', { level: 9, location: 'Yanagi', setKey: 'ThunderMetal' })
  // A finished disc, one that keeps its rolls and one with unknown odds
  add('4', { mainStatKey: 'atk_', level: 15 })
  add('5', {
    mainStatKey: 'pen_',
    level: 7,
    substats: [
      { key: 'crit_', upgrades: 2 },
      { key: 'crit_dmg_', upgrades: 1 },
      { key: 'atk_', upgrades: 2 },
      { key: 'anomProf', upgrades: 1 },
    ],
  })
  add('6', { mainStatKey: 'impact_', substats: [{ key: 'atk_', upgrades: 1 }] })
  const before = saved(database)

  const view = await renderDiscs(database)
  await openCheck('4', '5', '6')
  await upgradesChecked(/^3 discs checked for 5 agents\./)
  const here = upgradeRows()
  // The results of an Agent come in steps, but share one group.
  const groups = screen
    .getAllByRole('heading', { level: 3 })
    .map((heading) => heading.textContent)
  expect(groups).toEqual([...new Set(groups)])
  expect(saved(database)).toBe(before)
  view.unmount()

  const there: string[] = []
  for (const key of agents) {
    database.dbMeta.set({ optCharKey: key })
    const optimize = await renderOptimize(database)
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Upgrade candidates' })
      )
    })
    const { textContent } = await upgradesChecked(/^\d+ discs? checked/)
    // Neither page lists a disc that can't beat what the Agent wears.
    const rows = textContent!.includes('None can beat') ? [] : optimizeRows()
    for (const text of rows) {
      if (text.includes('Worn by')) continue
      const slot = text.match(/Slot \d/)![0]
      const mine = here.filter((other) => other.includes(`${key}, ${slot}`))
      expect(mine).toHaveLength(1)
      expect(numbers(mine[0])).toBe(numbers(text))
      there.push(mine[0])
    }
    optimize.unmount()
  }
  expect(there.sort()).toEqual([...here].sort())
  expect(there.length).toBeGreaterThan(6)
})

it('names the Agents that it leaves out, and what they are missing', async () => {
  const { database, add } = setup('Miyabi', 'Billy', 'Yanagi')
  database.chars.getOrCreate('Nicole')
  // A hit of an Agent who isn't in the squad
  database.teams.setTargetHit('Billy', {
    sheet: 'Nicole',
    name: 'standardDmgInst',
    dim: 'standardDmg',
  })
  const config = database.optConfigs.new({
    setFilter4: ['ChaosJazz'],
    setFilter2: ['ThunderMetal'],
  })
  database.teams.setTeammateOptConfigId('Yanagi', 'Yanagi', config)
  add('2')
  await renderDiscs(database)
  await openCheck('2')
  await upgradesChecked(/^1 disc checked for 1 agent\./)
  expect(upgradeRows()).toHaveLength(1)
  expect(row('Miyabi, Slot 2')).toBeTruthy()
  expect(note()).toContain('No gear to compare with: Nicole')
  expect(note()).toContain('No active optimization target: Billy')
  expect(note()).toContain(`${nothingToCompare}Yanagi`)
})

it('doesn’t blame only the filters for a finished disc that the Agent wears', async () => {
  const { database, add } = setup('Miyabi', 'Billy')
  add('2', { level: 15, location: 'Miyabi' })
  await renderDiscs(database)
  await openCheck('2')
  await upgradesChecked(/^1 disc checked for 0 agents\./)
  // The disc passes the filters of both, but neither can gain from it.
  expect(note()).toContain(`${nothingToCompare}Miyabi, Billy`)
})

it('follows the disc filters of each Agent, and the default ones without a search', async () => {
  const { database, add } = setup('Miyabi', 'Billy', 'Yanagi')
  const filter = (key: CharacterKey, filters: Partial<OptConfig>) =>
    database.teams.setTeammateOptConfigId(
      key,
      key,
      database.optConfigs.new(filters)
    )
  filter('Billy', { useEquipped: true, slot4: ['atk_'] })
  // Never opened on Optimize
  database.chars.getOrCreate('Ellen')
  database.wengines.new({
    ...initialWengine('DemaraBatteryMarkII'),
    location: 'Ellen',
  })
  add('2', { location: 'Yanagi' })
  add('4', { mainStatKey: 'def_', level: 15, substats: [] })
  const before = saved(database)
  await renderDiscs(database)
  await openCheck('2', '4')
  await upgradesChecked(/^2 discs checked/)
  const pairs = () =>
    upgradeRows()
      .map((text) => text.match(/(\w+), Slot \d/)![0])
      .sort()
  // Slot 4 with DEF does nothing for these targets, so it is only counted.
  expect(pairs()).toEqual(['Billy, Slot 2', 'Yanagi, Slot 2'])
  // Swing Jazz and DEF aren't recommended for Ellen.
  expect(note()).toContain(`${nothingToCompare}Ellen`)
  expect(screen.getByRole('dialog').textContent).toMatch(
    /2 comparisons with no improvement/
  )
  expect(saved(database)).toBe(before)
})

it('shows the target of each Agent once, looks up the squad and enemy, and opens Optimize', async () => {
  const { database, add } = setup('Anby', 'Billy')
  database.teams.setTeammate('Billy', 'Anby', 0)
  database.teams.setBangboo('Billy', 'Snap')
  database.teams.set('Billy', { enemyPreset: { ...heavyStriker, level: 50 } })
  database.teams.setTargetHit('Anby', {
    sheet: 'Anby',
    name: 'BasicAttackTurboVolt_0',
    dim: 'standardDmg',
  })
  add('2')
  await renderDiscs(database)
  await openCheck('2')
  await upgradesChecked(/^1 disc checked for 2 agents/)
  // Target labels can still be loading when the disc checks finish.
  await waitFor(() => {
    expect(screen.getAllByText(/Turbo Volt/)).toHaveLength(1)
    expect(screen.getByRole('dialog').textContent).not.toContain('…')
  }, waitOptions)
  const lookUp = screen.getByRole('button', {
    name: 'Squad and enemy of Billy',
  })
  await act(async () => {
    fireEvent.click(lookUp)
    await vi.dynamicImportSettled()
  })
  expect(lookUp.getAttribute('aria-expanded')).toBe('true')
  const basis = (await screen.findByLabelText('What the numbers use'))
    .textContent
  // The heading above names the target.
  expect(basis).toMatch(/^TargetDMG · Hit mode: \w+ · now [\d,]+/)
  expect(basis).toContain('SquadBilly, AnbyBangbooSnap · Effect off')
  expect(basis).toMatch(
    /EnemyHeavy Striker \(values changed\) · DEF 953 · Not stunned/
  )

  const link = screen.getByRole('link', {
    name: 'Open in Optimize: Billy',
  })
  // The browser opens it in a new tab as well, whichever Agent was used last.
  expect(link.getAttribute('href')).toBe('/optimize/Billy')
  await act(async () => fireEvent.click(link))
  expect(database.dbMeta.get().optCharKey).toBe('Billy')
  expect(
    await screen.findByRole('tab', { name: 'Setup' }, waitOptions)
  ).toBeTruthy()
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('drops only the work that an edit outdates, and all of it for another selection', async () => {
  const { database, add } = setup('Miyabi', 'Billy')
  const disc = add('2')
  const other = add('1')
  await renderDiscs(database)
  await openCheck('2')
  await upgradesChecked(/^1 disc checked for 2 agents/)
  const list = upgradeRows()

  // Neither the lock nor another disc changes a number.
  act(() => {
    database.discs.set(disc, { lock: true })
    add('3')
  })
  expect(screen.queryByText('Checking discs…')).toBeNull()
  expect(upgradeRows()).toEqual(list)

  // Hold the timers between the steps, however fast or slow the machine is.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  onTestFinished(() => void vi.useRealTimers())
  await act(async () => void database.teams.set('Billy', { enemyDef: 0 }))
  expect(screen.getByText('Checking discs…')).toBeTruthy()
  const progress = screen.getByRole('progressbar', { name: 'Checked discs' })
  expect(
    document.getElementById(progress.getAttribute('aria-describedby')!)!
      .textContent
  ).toBe('1 of 2 agents')
  expect(upgradeRows()).toEqual(list.filter((text) => text.includes('Miyabi,')))

  fireEvent.click(screen.getByRole('button', { name: 'Close' }))
  await act(async () => void (await vi.runAllTimersAsync()))
  vi.useRealTimers()
  select('2')
  select('1')
  fireEvent.click(screen.getByRole('button', { name: 'Upgrade candidates' }))
  await screen.findByRole('dialog')
  await upgradesChecked(/^1 disc checked for 2 agents/)
  expect(upgradeRows().join()).not.toContain('Slot 2')

  // Another tab or an import can remove a selected disc.
  act(() => void database.discs.remove(other))
  expect(
    screen.getByText('The selected discs are no longer in your inventory.')
  ).toBeTruthy()
  expect(
    screen.queryByRole('list', { name: 'Discs by average gain' })
  ).toBeNull()
})

it('works while Live Import locks the inventory', async () => {
  const { database, add } = setup()
  await linkEmptyInventory(database)
  database.chars.getOrCreate('Miyabi')
  database.wengines.new({
    ...initialWengine('DemaraBatteryMarkII'),
    location: 'Miyabi',
  })
  database.teams.getOrCreate('Miyabi')
  database.teams.setTeammateOptConfigId(
    'Miyabi',
    'Miyabi',
    database.optConfigs.new()
  )
  add('2')
  add('1')
  await renderDiscs(database)
  expect(database.canEditInventory()).toBe(false)
  const before = saved(database)
  await openCheck('2', '1')
  await upgradesChecked(/^2 discs checked for 1 agent/)
  expect(row('Miyabi, Slot 2')).toBeTruthy()
  expect(saved(database)).toBe(before)
})

const selection = () =>
  screen
    .getAllByRole('status')
    .map(({ textContent }) => textContent)
    .find((text) => text?.includes('selected'))

it('drops a deleted disc from the selection, also if a new disc gets its ID', async () => {
  const { database, add } = setup('Anby')
  add('1')
  const last = add('2')
  await renderDiscs(database)
  fireEvent.click(screen.getByRole('button', { name: 'Select discs' }))
  select('1')
  select('2')
  act(() => void database.discs.remove(last))
  expect(selection()).toBe('1 disc selected.')
  act(() => expect(add('3')).toBe(last))
  const added = await screen.findByRole<HTMLInputElement>('checkbox', {
    name: /Slot 3/,
  })
  expect(added.checked).toBe(false)
  expect(selection()).toBe('1 disc selected.')

  // Both at once, as a fast import could.
  select('3')
  act(() => {
    database.discs.remove(last)
    expect(add('4')).toBe(last)
  })
  expect(
    (await screen.findByRole<HTMLInputElement>('checkbox', { name: /Slot 4/ }))
      .checked
  ).toBe(false)
  expect(selection()).toBe('1 disc selected.')
})

it('shows the complete selection across filters and keeps it until explicitly cleared', async () => {
  const { database, add } = setup('Anby')
  add('1')
  add('2')
  await renderDiscs(database)
  expect(screen.queryByRole('checkbox')).toBeNull()
  const mode = screen.getByRole('button', { name: 'Select discs' })
  fireEvent.click(mode)
  expect(mode.getAttribute('aria-pressed')).toBe('true')
  const check = screen.getByRole<HTMLButtonElement>('button', {
    name: 'Upgrade candidates',
  })
  expect(check.disabled).toBe(true)
  select('1')
  select('2')
  expect(selection()).toBe('2 discs selected.')
  // The selection stays while the filters hide a disc.
  act(() =>
    database.displayDisc.set({
      filterOption: {
        ...database.displayDisc.get().filterOption,
        slotKeys: ['1'],
      },
    })
  )
  expect(await screen.findAllByRole('checkbox')).toHaveLength(1)
  expect(selection()).toBe('2 selected · 1 hidden')
  fireEvent.click(screen.getByRole('button', { name: 'Show selected' }))
  expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(2)
  fireEvent.click(screen.getByRole('button', { name: 'Back to results' }))
  expect(screen.getAllByRole('checkbox')).toHaveLength(1)
  select('1')
  expect(selection()).toBe('1 selected · 1 hidden')
  fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }))
  expect(check.disabled).toBe(true)
  select('1')
  expect(mode.textContent).toBe('Done selecting')
  fireEvent.click(mode)
  fireEvent.click(mode)
  expect(check.isConnected).toBe(false)
  expect(
    screen.getByRole<HTMLInputElement>('checkbox', { name: /Slot 1/ }).checked
  ).toBe(true)
})
