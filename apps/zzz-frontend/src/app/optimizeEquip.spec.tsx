import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  importZOOD,
  initialWengine,
  loadLiveImport,
  ZzzDatabase,
} from '@zenless-companion/zzz/db'
import { loadedSheetEntries } from '@zenless-companion/zzz/formula'
import { afterEach, beforeAll, expect, it, onTestFinished, vi } from 'vitest'
import { rejectStorageWrite } from '../../../../tools/testing/rejectStorageWrite'
import { SolverWorker } from '../../../../tools/testing/SolverWorker'
import { addDisc, addSearchDiscs } from './gearTestUtils'
import { linkEmptyInventory } from './liveImportTestUtils'
import * as testUtils from './optimizeTestUtils'

const { confirmEquip, equipName, linkGame, openSetting, openSetupRow } =
  testUtils
const { renderOptimize, setupAnby } = testUtils

beforeAll(loadLiveImport)

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

function setupBuild(
  transfer = false,
  { setupAnby, targetTurboVolt } = testUtils
) {
  vi.stubGlobal('Worker', SolverWorker)
  const { database } = setupAnby({
    optWengine: true,
    useEquipped: true,
    useEquippedWengine: true,
  })
  targetTurboVolt(database)
  const discIds = addSearchDiscs(
    database,
    transfer ? { '1': 'Billy', '6': 'Billy' } : {}
  )
  const wengineId = database.wengines.new({
    ...initialWengine('DemaraBatteryMarkII'),
    location: transfer ? 'Jane' : '',
  })
  const oldEngine = transfer
    ? database.wengines.new({
        ...initialWengine('SteamOven'),
        location: 'Anby',
        level: 1,
        modification: 0,
      })
    : ''
  const oldDisc = transfer
    ? database.discs.new({
        ...database.discs.getStorage(discIds[1]),
        setKey: 'SwingJazz',
        location: 'Anby',
        level: 0,
        substats: [],
      })
    : ''
  return { database, discIds, wengineId, oldEngine, oldDisc }
}

/** An older result, so no search has to run. It has no button to equip it. */
function saveResult(
  { database, discIds, wengineId }: ReturnType<typeof setupBuild>,
  configId = database.optConfigs.keys[0]
) {
  database.optConfigs.newOrSetGeneratedBuildList(configId, {
    buildDate: 1,
    builds: [{ discIds, wengineId, value: 42 }],
  })
}

/** The same gear as a saved build, which can be equipped without a search. */
function saveMine(
  { database, discIds, wengineId }: ReturnType<typeof setupBuild>,
  agent: CharacterKey = 'Anby'
) {
  database.generatedBuildList.saveBuild({
    agent,
    name: 'Mine',
    gear: { discIds, wengineId },
  })
}

function setupCannon() {
  const setup = setupBuild()
  const { database } = setup
  // Same live hit as CharCalcProvider.test.tsx, from the 3.4 Cannon Rotor sheet.
  const key = 'Billy'
  database.dbMeta.set({ optCharKey: key })
  database.chars.getOrCreate(key)
  database.teams.getOrCreate(key)
  const cannon = database.wengines.new({
    ...initialWengine('CannonRotor'),
    location: key,
  })
  const configId = database.optConfigs.new()
  database.teams.setTeammateOptConfigId(key, key, configId)
  database.teams.setTargetHit(key, {
    sheet: 'CannonRotor',
    name: 'damage',
    dim: 'standardDmg',
  })
  saveResult(setup, configId)
  saveMine(setup, key)
  return { ...setup, key, cannon } as const
}

function notifyLiveImportChange() {
  act(() =>
    window.dispatchEvent(
      new StorageEvent('storage', { key: 'zzzLiveImportEnabled' })
    )
  )
}

function setLiveImport(enabled: boolean) {
  if (enabled) localStorage.setItem('zzzLiveImportEnabled', 'true')
  else localStorage.removeItem('zzzLiveImportEnabled')
  notifyLiveImportChange()
}

const review = () =>
  fireEvent.click(screen.getByRole('button', { name: equipName('Mine') }))
/** What opens the swaps of the best result, or equips it */
const resultButton = () =>
  screen.queryByRole('button', {
    name: /^(Equip|Review|Show swaps) .*the best result$/,
  })

async function openBuild(transfer = false, utils = testUtils) {
  const setup = setupBuild(transfer, utils)
  const view = await utils.renderOptimize(setup.database)
  fireEvent.click(screen.getByRole('button', { name: /^optimize$/i }))
  await screen.findByText(/Best Result:/)
  return { ...setup, view }
}

function equip() {
  fireEvent.click(screen.getByRole('button', { name: equipName(1) }))
}

/** The texts of the changed slots in the open review, in order */
const reviewRows = () =>
  within(screen.getByRole('dialog'))
    .getAllByRole('listitem')
    .map((row) => row.textContent)

it('blocks a pending equip when another tab enables Live Import but keeps search and saved results available', async () => {
  const { database, oldEngine } = setupBuild(true)
  await linkEmptyInventory(database)
  localStorage.removeItem('zzzLiveImportEnabled')
  await renderOptimize(database)
  const optimize = () =>
    fireEvent.click(
      screen.getByRole('button', { name: /^(optimize|run again)$/i })
    )
  optimize()
  await screen.findByText(/Best Result:/)
  equip()
  const confirm = confirmEquip()
  // The other tab has enabled Live Import, but the storage event hasn't arrived yet.
  localStorage.setItem('zzzLiveImportEnabled', 'true')
  fireEvent.click(confirm)
  expect(database.chars.get('Anby')?.equippedWengine).toBe(oldEngine)
  notifyLiveImportChange()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(resultButton()).toBeNull()
  const saved = database.generatedBuildList.values[0]
  optimize()
  await waitFor(() =>
    expect(database.generatedBuildList.values[0]).not.toBe(saved)
  )
  expect(database.generatedBuildList.values[0].builds.length).toBeGreaterThan(0)
  expect(resultButton()).toBeNull()
  setLiveImport(false)
  expect(screen.getByRole('button', { name: equipName(1) })).toBeTruthy()
})

it('keeps and equips the original discs after importing a different file ID and reloading', async () => {
  const { database, discIds, wengineId, view } = await openBuild()
  view.unmount()
  const [original] = database.generatedBuildList.values
  const fileId = 'zzz_disc_99'
  const { format, version, dbVersion, source } = database.exportZOOD()
  const result = importZOOD(
    database,
    {
      format,
      version,
      dbVersion,
      source,
      discs: database.discs.values.map((disc) =>
        disc.id === discIds[1] ? { ...disc, id: fileId } : disc
      ),
    },
    false,
    false
  )
  expect(result.discIds.get(fileId)).toBe(discIds[1])
  const reopened = new ZzzDatabase(1, database.storage)
  expect(reopened.discs.keys).toEqual(Object.values(discIds))
  await renderOptimize(reopened)
  expect(reopened.generatedBuildList.values[0]).toMatchObject({
    target: original.target,
    targetLabel: original.targetLabel,
    buildDate: original.buildDate,
    builds: [{ discIds }],
  })
  expect(screen.getByText(/previous search/i)).toBeTruthy()
  // Its gear is the same, but only another search can offer to equip it.
  expect(resultButton()).toBeNull()
  reopened.generatedBuildList.saveBuild({
    agent: 'Anby',
    name: 'Mine',
    gear: original.builds[0],
  })
  await screen.findByRole('group', { name: 'Mine' })
  review()
  expect(reopened.chars.get('Anby')).toMatchObject({
    equippedDiscs: discIds,
    equippedWengine: wengineId,
  })
  // The swap is synchronous. The newly equipped W-Engine can suspend the
  // confirmation while its team sheet loads for the first time.
  await act(async () => {
    await vi.dynamicImportSettled()
  })
  expect(await screen.findByText(/Equipped Mine on Anby/)).toBeTruthy()
  expect(screen.getByText(/previous search/i)).toBeTruthy()
})

it('does not attach a newer search target to an imported legacy list with the same ID', async () => {
  const { database, view } = await openBuild()
  const [[id, { builds }]] = database.generatedBuildList.entries
  // The list belongs to a squad, so the file has that squad as well.
  const file = database.exportZOOD()
  act(() => {
    importZOOD(
      database,
      {
        ...file,
        generatedBuildList: [
          { id, buildDate: 1, builds: [{ ...builds[0], value: 42 }] },
        ],
      },
      false,
      false
    )
  })
  expect(screen.getByText(/previous search: Unknown target/)).toBeTruthy()
  expect(
    screen.getByRole('group', { name: 'Best Result' }).textContent
  ).toContain('Unknown metric 42')
  expect(resultButton()).toBeNull()
  view.unmount()
  const reopened = new ZzzDatabase(1, database.storage)
  await renderOptimize(reopened)
  const row = screen.getByRole('group', { name: 'Best Result' })
  expect(row.textContent).toContain('Unknown metric 42')
  expect(row.textContent).not.toMatch(/Turbo Volt/)
  // The stats below still compare with the equipped gear, but the score can't.
  expect(
    row.querySelector('[data-slot="build-score"]')!.textContent
  ).not.toMatch(/DMG|vs equipped/)
  expect(reopened.generatedBuildList.get(id)?.target).toBeUndefined()
})

it('has no button to equip a result once the target changes, until the next search', async () => {
  const { database } = await openBuild(true)
  expect(resultButton()).toBeTruthy()
  act(() => {
    database.teams.setTargetHit('Anby', {
      sheet: 'stat',
      name: 'pen',
      dim: 'final',
    })
  })
  expect(screen.getByText(/previous search/i)).toBeTruthy()
  expect(resultButton()).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /^optimize$/i }))
  await waitFor(() => expect(resultButton()).toBeTruthy())
})

it('shows the swaps of a result, blocks a missing piece on confirm and returns to search controls', async () => {
  const { database, discIds, oldEngine } = await openBuild(true)
  equip()
  const rows = reviewRows()
  expect(rows[0]).toMatch(
    /Slot 1.*Worn by Billy.*Astral Voice.*Goes to Billy.*Swing Jazz/
  )
  expect(rows[6]).toMatch(
    /Worn by Jane.*Demara Battery Mark II.*Goes to Jane.*Steam Oven/
  )
  act(() => {
    database.discs.remove(discIds[6])
  })
  const before = database.exportZOOD()
  fireEvent.click(confirmEquip())
  expect((await screen.findByRole('alert')).textContent).toMatch(/missing/i)
  expect(database.exportZOOD()).toEqual(before)
  expect(database.wengines.getStorage(oldEngine).location).toBe('Anby')
  expect(database.discs.getStorage(discIds[1]).location).toBe('Billy')
  fireEvent.click(screen.getByRole('button', { name: 'Back to search' }))
  expect(document.activeElement).toBe(
    screen.getByRole('region', { name: 'Search controls' })
  )
})

it('confirms equip even when swapping out the W-Engine supplying the current hit', async () => {
  const { database, discIds } = setupCannon()
  database.discs.set(discIds[1], { location: 'Jane' })
  await renderOptimize(database)
  await screen.findByRole('group', { name: 'Best Result' })
  review()
  fireEvent.click(confirmEquip())
  expect(await screen.findByText(/target is unavailable/i)).toBeTruthy()
  expect(screen.queryByRole('group', { name: 'Best Result' })).toBeNull()
  expect(
    screen.getByText(/Equipped Mine on Billy/).closest('[role="status"]')
  ).toBeTruthy()
})

it('equips inventory gear directly and tracks the equipped build when the baseline changes', async () => {
  const { database, discIds, wengineId } = await openBuild()
  expect(
    screen.getByRole('button', {
      name: 'Equip W-Engine and 6 discs of the best result',
    })
  ).toBeTruthy()
  equip()
  expect(screen.queryByRole('dialog')).toBeNull()
  await waitFor(() =>
    expect(
      screen.getAllByRole('status').map((status) => status.textContent)
    ).toContainEqual(
      expect.stringMatching(
        /Equipped the best result on Anby.*over the old build/
      )
    )
  )
  expect(screen.getByText('Equipped')).toBeTruthy()
  expect(screen.queryByRole('button', { name: equipName(1) })).toBeNull()
  expect(database.chars.get('Anby')).toMatchObject({
    equippedDiscs: discIds,
    equippedWengine: wengineId,
  })
  for (const id of Object.values(discIds))
    expect(database.discs.getStorage(id).location).toBe('Anby')
  expect(database.wengines.getStorage(wengineId).location).toBe('Anby')
  fireEvent.click(screen.getByRole('button', { name: 'Run again' }))
  await waitFor(() =>
    expect(screen.queryByText(/Equipped the best result on Anby/)).toBeNull()
  )
  // The button says it, so nothing else does.
  expect(
    screen.getByRole('group', { name: 'Best Result' }).textContent
  ).not.toMatch(/your gear|Same|No stat changes|Changed stats/)
  expect(screen.getByText('Equipped')).toBeTruthy()
  act(() => {
    database.discs.set(discIds[1], { location: '' })
  })
  // Every build replaces the agent's own gear, so the result still holds.
  expect(screen.queryByText('Equipped')).toBeNull()
  expect(screen.getByRole('button', { name: equipName(1) })).toBeTruthy()
})

it('shows piece by piece what the best build changes, and says so on the button of a saved copy', async () => {
  const setup = setupBuild(true)
  const { database, discIds, wengineId } = setup
  saveResult(setup)
  saveMine(setup)
  await renderOptimize(database)
  const best = () => within(screen.getByRole('group', { name: 'Best Result' }))
  const pieces = () =>
    within(best().getByRole('list', { name: 'Selected gear' }))
      .getAllByRole('listitem')
      .map((piece) => {
        const source = within(piece).getByText(/^(From|Unequipped|Same)/)
        const agent = within(source).queryByRole('img')
        return agent ? `From ${agent.getAttribute('alt')}` : source.textContent
      })
  expect(pieces()).toEqual([
    'From Jane',
    'From Billy',
    'Unequipped',
    'Unequipped',
    'Unequipped',
    'Unequipped',
    'From Billy',
  ])
  const cards = within(best().getByRole('list', { name: 'Selected gear' }))
  expect(cards.getAllByText('Swap')).toHaveLength(2)
  expect(cards.getAllByText('New')).toHaveLength(5)
  act(() => {
    for (const slot of ['1', '2', '3', '4'] as const)
      database.discs.set(discIds[slot], { location: 'Anby' })
    database.wengines.set(wengineId, { location: 'Anby' })
  })
  // When run in isolation the equipped W-Engine sheet is still cold.
  await act(() => vi.dynamicImportSettled())
  expect(pieces().filter((text) => text.endsWith('Same'))).toHaveLength(5)
  review()
  expect(confirmEquip().textContent).toBe('Equip 2 discs')
})

it('previews swaps and empty slots, cancels without changes and confirms every swap together', async () => {
  const { database, discIds, wengineId, oldEngine, oldDisc } =
    await openBuild(true)
  const before = database.exportZOOD()
  equip()
  const dialog = screen.getByRole('dialog', {
    name: /equip the best result on Anby/i,
  })
  const rows = reviewRows()
  expect(rows).toHaveLength(7)
  expect(rows[0]).toMatch(
    /Slot 1.*Worn by Billy.*Astral Voice.*Goes to Billy.*Swing Jazz/
  )
  expect(rows[1]).toMatch(
    /Slot 2.*In the inventory.*Astral Voice.*Fills an empty slot/
  )
  expect(rows[5]).toMatch(
    /Slot 6.*Worn by Billy.*Bloodwing Nocturne.*Fills an empty slot/
  )
  expect(rows[6]).toMatch(
    /W-Engine.*Worn by Jane.*Demara Battery Mark II.*Goes to Jane.*Steam Oven/
  )
  expect(within(dialog).getAllByText(/will have an empty slot/)).toHaveLength(1)
  expect(
    within(dialog).getByText('Billy will have an empty slot: Disc 6')
  ).toBeTruthy()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(database.exportZOOD()).toEqual(before)
  equip()
  fireEvent.click(confirmEquip())
  expect(
    await screen.findByText(/Equipped the best result on Anby/)
  ).toBeTruthy()
  expect(database.chars.get('Anby')).toMatchObject({
    equippedDiscs: discIds,
    equippedWengine: wengineId,
  })
  expect(database.chars.get('Billy')?.equippedDiscs).toMatchObject({
    1: oldDisc,
    6: '',
  })
  expect(database.chars.get('Jane')?.equippedWengine).toBe(oldEngine)
  expect(database.discs.getStorage(oldDisc).location).toBe('Billy')
  expect(database.wengines.getStorage(oldEngine).location).toBe('Jane')
  expect(database.wengines.getStorage(wengineId).location).toBe('Anby')
  for (const id of Object.values(discIds))
    expect(database.discs.getStorage(id).location).toBe('Anby')
})

it('shows the stats of both discs, and only the slots that change', async () => {
  const setup = setupBuild(true)
  const { database, discIds, wengineId, oldDisc } = setup
  for (const slot of ['2', '3', '4', '5', '6'] as const)
    database.discs.set(discIds[slot], { location: 'Anby' })
  database.wengines.set(wengineId, { location: 'Anby' })
  database.discs.set(oldDisc, {
    level: 3,
    substats: [
      { key: 'pen', upgrades: 1 },
      { key: 'anomProf', upgrades: 1 },
      { key: 'crit_dmg_', upgrades: 2 },
    ],
  })
  saveMine(setup)
  await renderOptimize(database)
  review()
  const [row, ...others] = within(screen.getByRole('dialog')).getAllByRole(
    'listitem'
  )
  expect(others).toHaveLength(0)
  expect(row.textContent).toMatch(
    /Slot 1.*Worn by Billy.*2200.*6\.0% \+1.*9\.6% \+1.*Goes to Billy.*Swing Jazz/
  )
  const stats = row.textContent.match(
    /HP|ATK|DEF|PEN|CRIT Rate|CRIT DMG|Anomaly Proficiency/g
  )
  expect(stats).toEqual([
    ...['HP', 'ATK', 'DEF', 'CRIT Rate', 'CRIT DMG'],
    ...['HP', 'PEN', 'Anomaly Proficiency', 'CRIT DMG'],
  ])
  expect(screen.queryByText(/will have an empty slot/)).toBeNull()
})

/** What the Agent wears. Opens the panel with it, if it isn't open. */
const gearTiles = () => openSetupRow('eq')

/** A click that takes the focus, as in a browser */
function press(button: HTMLElement) {
  act(() => button.focus())
  fireEvent.click(button)
}

const swapTitle = /^(Choose|Swap) /
/** Opens the swap dialog of an equipped piece or an empty slot in Setup. */
async function openSwap(tile: RegExp) {
  // Each tile also has a button that edits its piece.
  const [swap] = gearTiles()
    .getAllByRole('button', { name: tile })
    .filter((button) => !/^Edit/.test(button.ariaLabel ?? ''))
  press(swap)
  return within(await screen.findByRole('dialog', { name: swapTitle }))
}

it('swaps in a disc from another Agent in Setup, names what they have left and gives both their gear back', async () => {
  const { database } = setupAnby({})
  const own = addDisc(database, '4', { location: 'Anby' })
  const theirs = addDisc(database, '4', {
    setKey: 'AstralVoice',
    location: 'Billy',
  })
  await renderOptimize(database, false)
  const dialog = await openSwap(/slot 4/i)
  fireEvent.click(dialog.getByRole('button', { name: /Astral Voice/ }))
  expect(database.chars.get('Anby')?.equippedDiscs[4]).toBe(theirs)
  const notice = await screen.findByRole('alert')
  expect(notice.textContent).toContain(
    'Astral Voice · Slot 4 · Lv. 0 moved from Billy to Anby.'
  )
  expect(notice.textContent).toContain('Billy now has Swing Jazz · Lv. 0.')
  press(within(notice).getByRole('button', { name: 'Undo' }))
  expect(database.chars.get('Anby')?.equippedDiscs[4]).toBe(own)
  expect(database.chars.get('Billy')?.equippedDiscs[4]).toBe(theirs)
  expect(screen.getByRole('alert').textContent).toBe('Equipment restored.')
  expect(document.activeElement).toBe(
    gearTiles().getByRole('button', { name: /slot 4/i })
  )
})

it('keeps the message of a W-Engine swap while its sheet loads, in place of the one of an earlier disc swap', async () => {
  const { database } = setupAnby({})
  addDisc(database, '4')
  const theirs = database.wengines.new({
    ...initialWengine('PreciousFossilizedCore'),
    location: 'Billy',
  })
  await renderOptimize(database, false)
  const discs = await openSwap(/slot 4/)
  fireEvent.click(discs.getByRole('button', { name: /Swing Jazz/ }))
  const free = (await screen.findByRole('alert')).textContent
  expect(free).toBe('Swing Jazz · Slot 4 · Lv. 0 moved to Anby.Undo')
  const wengines = await openSwap(/No W-Engine equipped/)
  fireEvent.click(wengines.getByText('Precious Fossilized Core'))
  // The new W-Engine loads its sheet, and the page with it. No other test in
  // this file may load that sheet.
  expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
  const text =
    'Precious Fossilized Core moved from Billy to Anby.Billy now has no W-Engine.Undo'
  expect(screen.getByRole('alert').textContent).toBe(text)
  await act(() => vi.dynamicImportSettled())
  await testUtils.shownAgent('Anby')
  expect(screen.getByRole('alert').textContent).toBe(text)
  press(screen.getByRole('button', { name: 'Undo' }))
  expect(database.chars.get('Billy')?.equippedWengine).toBe(theirs)
  expect(database.chars.get('Anby')?.equippedWengine).toBe('')
  expect(screen.getByRole('alert').textContent).toBe('Equipment restored.')
  expect(document.activeElement).toBe(
    gearTiles().getByRole('button', { name: /No W-Engine equipped/ })
  )
})

it('says that the replaced W-Engine went to the inventory without naming another Agent', async () => {
  const { database } = setupAnby({})
  const old = database.wengines.new({
    ...initialWengine('SteamOven'),
    location: 'Anby',
  })
  const next = database.wengines.new(initialWengine('DemaraBatteryMarkII'))
  await renderOptimize(database, false)
  const swap = await openSwap(/Steam Oven/)
  fireEvent.click(swap.getByText('Demara Battery Mark II'))
  expect((await screen.findByRole('alert')).textContent).toMatch(
    /^Demara Battery Mark II moved to Anby\.Steam Oven moved to inventory\.Undo$/i
  )
  await act(() => vi.dynamicImportSettled())
  fireEvent.click(await screen.findByRole('button', { name: 'Undo' }))
  expect(database.chars.get('Anby')?.equippedWengine).toBe(old)
  expect(database.wengines.get(next)?.location).toBe('')
})

it('undoes taking off a disc by hand', async () => {
  const { database } = setupAnby({})
  const own = addDisc(database, '4', { location: 'Anby' })
  await renderOptimize(database, false)
  const swap = await openSwap(/slot 4/i)
  fireEvent.click(swap.getByRole('button', { name: 'Unequip Disc' }))
  expect(database.discs.get(own)?.location).toBe('')
  expect((await screen.findByRole('alert')).textContent).toMatch(
    /moved from Anby to inventory\.Anby now has nothing in slot 4\./i
  )
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(database.discs.get(own)?.location).toBe('Anby')
})

/** Swaps in Billy's disc for the one that Anby wears. */
async function takeFromBilly(
  prepare: (database: ZzzDatabase) => Promise<unknown> = async () => {}
) {
  const { database } = setupAnby({})
  const own = addDisc(database, '4', { location: 'Anby' })
  const theirs = addDisc(database, '4', {
    setKey: 'AstralVoice',
    location: 'Billy',
  })
  await prepare(database)
  const view = await renderOptimize(database, false)
  const swap = await openSwap(/slot 4/i)
  fireEvent.click(swap.getByRole('button', { name: /Astral Voice/ }))
  expect(await screen.findByRole('button', { name: 'Undo' })).toBeTruthy()
  return { database, own, theirs, view }
}

it('gives both Agents their gear back after a lock, but changes nothing once either wears something else', async () => {
  const { database, own, theirs } = await takeFromBilly()
  act(() => {
    database.discs.set(theirs, { lock: true })
  })
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(database.discs.get(theirs)).toMatchObject({
    location: 'Billy',
    lock: true,
  })
  const swap = await openSwap(/slot 4/i)
  fireEvent.click(swap.getByRole('button', { name: /Astral Voice/ }))
  let other = ''
  act(() => {
    other = addDisc(database, '4', { location: 'Billy' })
  })
  fireEvent.click(await screen.findByRole('button', { name: 'Undo' }))
  expect(screen.getByRole('alert').textContent).toMatch(
    /^Equipment changed again/
  )
  expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
  expect(database.chars.get('Anby')?.equippedDiscs[4]).toBe(theirs)
  expect(database.chars.get('Billy')?.equippedDiscs[4]).toBe(other)
  expect(database.discs.get(own)?.location).toBe('')
})

it('goes to the selected tab after an Undo from the results', async () => {
  const { database, own } = await takeFromBilly()
  const tab = screen.getByRole('tab', { name: 'Optimize & Builds' })
  await testUtils.openBuildsTab(tab)
  await testUtils.nextFrame()
  // What the browser does with a tile on the hidden tab.
  const hidden = document.querySelectorAll<HTMLElement>('[hidden] button')
  expect(hidden.length).toBeGreaterThan(0)
  for (const button of hidden) button.focus = () => {}
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(database.chars.get('Anby')?.equippedDiscs[4]).toBe(own)
  expect(document.activeElement).toBe(tab)
})

it.each(['Agent', 'editor', 'database slot', 'lock', 'piece'] as const)(
  'takes the message of a swap by hand away with a change of the %s',
  async (change) => {
    const { database, theirs, view } = await takeFromBilly(async (database) => {
      if (change !== 'lock') return
      await linkGame(database)
      localStorage.removeItem('zzzLiveImportEnabled')
    })
    if (change === 'Agent') await testUtils.switchAgent('Anby', 'Billy')
    if (change === 'database slot') view.switchDatabase(setupAnby({}).database)
    if (change === 'lock') setLiveImport(true)
    if (change === 'editor')
      fireEvent.click(screen.getByRole('button', { name: 'Edit Anby' }))
    if (change === 'piece') {
      act(() => {
        database.discs.remove(theirs)
      })
    }
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Undo', hidden: true })
      ).toBeNull()
    )
    if (change === 'editor')
      expect(screen.getByRole('dialog', { name: 'Edit Anby' })).toBeTruthy()
  }
)

it('returns to the slot when the message is closed or dismissed with Escape', async () => {
  await takeFromBilly()
  const tile = () => gearTiles().getByRole('button', { name: /slot 4/i })
  act(() => screen.getByRole('button', { name: 'Undo' }).focus())
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByRole('dialog', { name: 'Gear' })).toBeTruthy()
  expect(document.activeElement).toBe(tile())
  const swap = await openSwap(/slot 4/i)
  fireEvent.click(swap.getByRole('button', { name: /Swing Jazz/ }))
  const close = within(await screen.findByRole('alert')).getByRole('button', {
    name: 'Close',
  })
  act(() => close.focus())
  fireEvent.click(close)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(document.activeElement).toBe(tile())
})

it('takes the message of a swap by hand away once a build is equipped', async () => {
  const { database, discIds } = await openBuild()
  fireEvent.click(screen.getByRole('tab', { name: 'Setup' }))
  const swap = await openSwap(/slot 1/)
  fireEvent.click(swap.getByRole('button', { name: /Astral Voice/ }))
  expect(await screen.findByRole('button', { name: 'Undo' })).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: 'Optimize & Builds' }))
  fireEvent.click(await screen.findByRole('button', { name: equipName(1) }))
  expect(database.chars.get('Anby')?.equippedDiscs).toEqual(discIds)
  expect(
    await screen.findByRole('button', { name: /undo.*the best result/i })
  ).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
})

it('takes the message of a swap by hand away before it covers a review', async () => {
  await openBuild(true)
  fireEvent.click(screen.getByRole('tab', { name: 'Setup' }))
  const swap = await openSwap(/slot 2/)
  fireEvent.click(swap.getByRole('button', { name: /Astral Voice/ }))
  expect(await screen.findByRole('button', { name: 'Undo' })).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: 'Optimize & Builds' }))
  fireEvent.click(await screen.findByRole('button', { name: equipName(1) }))
  expect(confirmEquip()).toBeTruthy()
  expect(
    screen.queryByRole('button', { name: 'Undo', hidden: true })
  ).toBeNull()
})

it('undoes all swaps once from Setup and refreshes the build comparison', async () => {
  const { database, discIds, wengineId, oldEngine, oldDisc } =
    await openBuild(true)
  equip()
  fireEvent.click(confirmEquip())
  const undo = { name: /undo.*the best result.*Anby/i }
  expect(await screen.findByRole('button', undo)).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: 'Setup' }))
  fireEvent.click(await screen.findByRole('button', undo))
  expect(
    (await screen.findByText(/restored.*Anby/i)).closest('[role="status"]')
  ).toBeTruthy()
  expect(screen.queryByRole('button', undo)).toBeNull()
  expect(database.chars.get('Anby')).toMatchObject({
    equippedDiscs: { 1: oldDisc, 2: '', 3: '', 4: '', 5: '', 6: '' },
    equippedWengine: oldEngine,
  })
  expect(database.chars.get('Billy')?.equippedDiscs).toMatchObject({
    1: discIds[1],
    6: discIds[6],
  })
  expect(database.chars.get('Jane')?.equippedWengine).toBe(wengineId)
  expect(database.discs.getStorage(oldDisc).location).toBe('Anby')
  expect(database.wengines.getStorage(oldEngine).location).toBe('Anby')
  expect(database.wengines.getStorage(wengineId).location).toBe('Jane')
  for (const [slot, id] of Object.entries(discIds))
    expect(database.discs.getStorage(id).location).toBe(
      slot === '1' || slot === '6' ? 'Billy' : ''
    )
  fireEvent.click(screen.getByRole('tab', { name: 'Optimize & Builds' }))
  expect(await screen.findByRole('button', { name: equipName(1) })).toBeTruthy()
  expect(screen.queryByRole('button', undo)).toBeNull()
  expect(screen.queryByText(/Equipped the best result on Anby/)).toBeNull()
  const row = within(screen.getByRole('group', { name: 'Best Result' }))
  expect(row.getByText(/over your gear/i)).toBeTruthy()
})

it('preserves later locks and unrelated assignments when undoing a transfer', async () => {
  const { database, discIds, oldEngine } = await openBuild(true)
  equip()
  fireEvent.click(confirmEquip())
  const undo = await screen.findByRole('button', {
    name: /undo.*the best result/i,
  })
  let extra = ''
  act(() => {
    database.wengines.set(oldEngine, { lock: true })
    database.discs.set(discIds[1], { lock: true })
    extra = database.discs.new({
      ...database.discs.getStorage(discIds[2]),
      location: 'Billy',
    })
  })
  fireEvent.click(undo)
  expect(database.discs.getStorage(discIds[1])).toMatchObject({
    location: 'Billy',
    lock: true,
  })
  expect(database.wengines.getStorage(oldEngine)).toMatchObject({
    location: 'Anby',
    lock: true,
  })
  expect(database.chars.get('Billy')?.equippedDiscs[2]).toBe(extra)
  expect(database.discs.getStorage(extra).location).toBe('Billy')
})

it('keeps Undo through a new search, cancellation and failure, then replaces it on success', async () => {
  const { database, discIds, wengineId } = await openBuild()
  equip()
  const slots = (await openSetting('Main stats')).getByLabelText(
    'Eligible discs by slot'
  )
  let alternate = ''
  act(() => {
    alternate = database.discs.new({
      ...database.discs.getStorage(discIds[1]),
      substats: [
        { key: 'atk_', upgrades: 1 },
        { key: 'def_', upgrades: 3 },
        { key: 'crit_', upgrades: 2 },
        { key: 'crit_dmg_', upgrades: 2 },
      ],
      location: 'Billy',
    })
  })
  await waitFor(() => expect(slots.textContent).toMatch(/^Disc 12/))
  fireEvent.click(screen.getByRole('button', { name: /^optimize$/i }))
  await screen.findByText(/Build 2:/)
  fireEvent.click(screen.getByRole('button', { name: 'Expand build 2' }))
  const chooseAlternative = () =>
    fireEvent.click(screen.getByRole('button', { name: equipName(2) }))
  const originalUndo = { name: /undo.*the best result.*Anby/i }
  chooseAlternative()
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(await screen.findByRole('button', originalUndo)).toBeTruthy()
  chooseAlternative()
  const reject = vi
    .spyOn(database.storage, 'set')
    .mockImplementationOnce(() => {
      throw new DOMException('Storage full', 'QuotaExceededError')
    })
  try {
    fireEvent.click(confirmEquip())
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /could not save/i
    )
  } finally {
    reject.mockRestore()
  }
  expect(screen.getByRole('button', originalUndo)).toBeTruthy()
  chooseAlternative()
  fireEvent.click(confirmEquip())
  const undo = await screen.findByRole('button', {
    name: /undo.*build 2.*Anby/i,
  })
  expect(database.discs.getStorage(alternate).location).toBe('Anby')
  expect(database.discs.getStorage(discIds[1]).location).toBe('Billy')
  fireEvent.click(undo)
  expect(database.discs.getStorage(alternate).location).toBe('Billy')
  expect(database.chars.get('Anby')).toMatchObject({
    equippedDiscs: discIds,
    equippedWengine: wengineId,
  })
  expect(screen.queryByRole('button', { name: /undo/i })).toBeNull()
  expect(screen.queryByText(/Equipped build .* on Anby/)).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('undoes the equip after a switch to another Agent', async () => {
  const { database, oldEngine } = await openBuild(true)
  equip()
  fireEvent.click(confirmEquip())
  const undo = { name: /undo.*the best result.*Anby/i }
  expect(await screen.findByRole('button', undo)).toBeTruthy()
  await testUtils.switchAgent('Anby', 'Billy')
  fireEvent.click(await screen.findByRole('button', undo))
  await screen.findByText(/restored.*Anby/i)
  expect(database.chars.get('Anby')?.equippedWengine).toBe(oldEngine)
})

it.each(['switch', 'reload'])('clears Undo on database %s', async (action) => {
  const { database, view, wengineId } = await openBuild()
  equip()
  const undo = { name: /undo.*the best result/i }
  expect(await screen.findByRole('button', undo)).toBeTruthy()
  if (action === 'switch') {
    view.switchDatabase(setupAnby({}).database)
    expect(screen.queryByRole('button', undo)).toBeNull()
    view.switchDatabase(database)
  } else {
    view.unmount()
    await renderOptimize(new ZzzDatabase(1, database.storage))
  }
  expect(await screen.findByText('Equipped')).toBeTruthy()
  expect(screen.queryByRole('button', undo)).toBeNull()
  expect(database.wengines.getStorage(wengineId).location).toBe('Anby')
})

it('rolls back a rejected Undo and lets the player retry', async () => {
  const { database, discIds, oldDisc, oldEngine } = await openBuild(true)
  equip()
  fireEvent.click(confirmEquip())
  const undo = await screen.findByRole('button', {
    name: /undo.*the best result/i,
  })
  const reject = rejectStorageWrite(database, oldEngine)
  try {
    fireEvent.click(undo)
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /could not save/i
    )
    expect(database.discs.getStorage(oldDisc).location).toBe('Billy')
    expect(database.discs.getStorage(discIds[6]).location).toBe('Anby')
    expect(database.wengines.getStorage(oldEngine).location).toBe('Jane')
    expect(database.chars.get('Anby')?.equippedDiscs).toEqual(discIds)
  } finally {
    reject.mockRestore()
  }
  fireEvent.click(
    screen.getByRole('button', { name: /undo.*the best result/i })
  )
  expect(database.discs.getStorage(oldDisc).location).toBe('Anby')
  expect(database.wengines.getStorage(oldEngine).location).toBe('Anby')
  expect(screen.queryByRole('alert')).toBeNull()
})

it.each([
  'filled slot',
  'moved disc',
  'deleted engine',
  'replaced engine',
  'replaced disc',
] as const)(
  'blocks the entire Undo after a later edit (%s)',
  async (change) => {
    const { database, discIds, oldDisc, oldEngine, wengineId } =
      await openBuild(true)
    equip()
    fireEvent.click(confirmEquip())
    const undo = await screen.findByRole('button', {
      name: /undo.*the best result/i,
    })
    act(() => {
      if (change === 'filled slot')
        database.discs.new({
          ...database.discs.getStorage(discIds[6]),
          location: 'Billy',
        })
      if (change === 'moved disc') database.discs.set(oldDisc, { location: '' })
      if (change === 'deleted engine') database.wengines.remove(oldEngine)
      if (change === 'replaced engine') {
        const engine = database.wengines.remove(oldEngine)!
        expect(database.wengines.new(engine)).toBe(oldEngine)
      }
      if (change === 'replaced disc') {
        const disc = database.discs.remove(oldDisc)!
        expect(database.discs.new(disc)).toBe(oldDisc)
      }
    })
    const edited = database.exportZOOD()
    fireEvent.click(undo)
    expect(database.exportZOOD()).toEqual(edited)
    expect(database.discs.getStorage(discIds[6]).location).toBe('Anby')
    expect(database.wengines.getStorage(wengineId).location).toBe('Anby')
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /undo.*changed.*missing/i
    )
  }
)

it.each(['owner', 'empty slot', 'displaced item', 'missing item'] as const)(
  'stops the entire equip if a previously reviewed %s changes',
  async (change) => {
    const { database, discIds, oldEngine, wengineId } = await openBuild(true)
    equip()
    act(() => {
      if (change === 'owner')
        database.discs.set(discIds[1], { location: 'Jane' })
      if (change === 'empty slot')
        database.discs.set(discIds[2], { location: 'Anby' })
      if (change === 'displaced item')
        database.wengines.set(oldEngine, { phase: 2 })
      if (change === 'missing item') database.wengines.remove(wengineId)
    })
    const before = database.exportZOOD()
    fireEvent.click(confirmEquip())
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /equipment.*changed|missing/i
    )
    expect(database.exportZOOD()).toEqual(before)
    expect(database.discs.getStorage(discIds[6]).location).toBe('Billy')
    expect(database.wengines.getStorage(oldEngine).location).toBe('Anby')
  }
)

it('preserves every saved assignment when storage rejects the W-Engine transfer', async () => {
  const { database, discIds, wengineId, oldDisc, oldEngine } =
    await openBuild(true)
  equip()
  const before = database.exportZOOD()
  const reject = rejectStorageWrite(database, wengineId)
  try {
    fireEvent.click(confirmEquip())
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /could not save/i
    )
    expect(database.exportZOOD()).toEqual(before)
    expect(database.chars.get('Anby')).toMatchObject({
      equippedDiscs: { 1: oldDisc, 6: '' },
      equippedWengine: oldEngine,
    })
    expect(database.chars.get('Billy')?.equippedDiscs).toMatchObject({
      1: discIds[1],
      6: discIds[6],
    })
    expect(database.chars.get('Jane')?.equippedWengine).toBe(wengineId)
    for (const id of [...Object.values(discIds), oldDisc])
      expect(database.discs.getStorage(id).location).toBe(
        database.discs.get(id)?.location
      )
    expect(database.wengines.getStorage(wengineId).location).toBe('Jane')
    expect(database.wengines.getStorage(oldEngine).location).toBe('Anby')
  } finally {
    reject.mockRestore()
  }
})

it('preserves a newer saved assignment even if the open page has not seen it yet', async () => {
  const { database, discIds, wengineId, oldEngine } = await openBuild(true)
  equip()
  const { storage } = database
  storage.set(wengineId, {
    ...database.wengines.getStorage(wengineId),
    location: '',
  })
  fireEvent.click(confirmEquip())
  expect((await screen.findByRole('alert')).textContent).toMatch(
    /equipment.*changed/i
  )
  expect(database.wengines.getStorage(wengineId).location).toBe('')
  expect(database.wengines.getStorage(oldEngine).location).toBe('Anby')
  expect(database.discs.getStorage(discIds[1]).location).toBe('Billy')
})

/** A result with pieces that others wear, while Live Import follows the game. */
async function openLocked({
  connect = true,
  prepare,
}: {
  connect?: boolean
  prepare?: (setup: ReturnType<typeof setupBuild>) => void
} = {}) {
  const setup = setupBuild(true)
  const { database, oldDisc } = setup
  // Live Import doesn't accept a disc without substats.
  database.discs.set(oldDisc, {
    substats: [
      { key: 'pen', upgrades: 1 },
      { key: 'anomProf', upgrades: 1 },
      { key: 'crit_dmg_', upgrades: 1 },
    ],
  })
  saveResult(setup)
  saveMine(setup)
  prepare?.(setup)
  const game = await linkGame(database)
  const view = await renderOptimize(database)
  if (connect) game.connect()
  return { ...setup, game, view }
}
const showSwaps = (name = 'Mine') =>
  fireEvent.click(
    screen.getByRole('button', { name: `Show swaps for ${name}` })
  )
const swapDialog = () => within(screen.getByRole('dialog'))
const swapStatus = () =>
  swapDialog()
    .getAllByRole('status')
    .map(({ textContent }) => textContent)
    .filter(Boolean)

it('lists the swaps to make in the game while the inventory is locked, and writes nothing', async () => {
  const { database } = await openLocked()
  const before = database.exportZOOD()
  const opener = screen.getByRole('button', {
    name: 'Show swaps for Mine',
  })
  // The gear of a result already shows them.
  expect(resultButton()).toBeNull()
  opener.focus()
  fireEvent.click(opener)
  const dialog = screen.getByRole('dialog', {
    name: 'Swaps for Mine on Anby',
  })
  const rows = reviewRows()
  expect(rows).toHaveLength(7)
  expect(rows[0]).toMatch(
    /Slot 1.*Worn by Billy.*Astral Voice.*Goes to Billy.*Swing Jazz/
  )
  expect(rows[1]).toMatch(/Slot 2.*In the inventory.*Fills an empty slot/)
  expect(rows[6]).toMatch(/W-Engine.*Worn by Jane.*Goes to Jane.*Steam Oven/)
  expect(dialog.textContent).not.toMatch(/swaps in the game/)
  expect(dialog.textContent).not.toMatch(/confirm/i)
  expect(dialog.textContent).toMatch(/Billy will have an empty slot: Disc 6/)
  expect(swapStatus()).toEqual(['0 of 7 swaps made.'])
  const buttons = within(dialog).getAllByRole('button')
  expect(buttons.map(({ textContent }) => textContent)).toEqual(['Close'])
  fireEvent.click(buttons[0])
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await waitFor(() => expect(document.activeElement).toBe(opener))
  expect(database.exportZOOD()).toEqual(before)
})

it('ticks each swap as the game reports it, until the build is equipped', async () => {
  const { discIds, wengineId, oldDisc, oldEngine, game } = await openLocked()
  showSwaps()
  const [progress] = swapDialog()
    .getAllByRole('status')
    .filter(({ textContent }) => textContent)
  game.sync({
    [discIds[1]]: { location: 'Anby' },
    [oldDisc]: { location: 'Billy' },
  })
  expect(reviewRows()).toHaveLength(7)
  expect(reviewRows()[0]).toMatch(/Slot 1Done.*Worn by Anby.*Astral Voice/)
  expect(reviewRows()[0]).not.toMatch(/Swing Jazz|Goes to|empty/)
  expect(reviewRows()[1]).not.toMatch(/Done/)
  expect(progress.textContent).toBe('1 of 7 swaps made.')

  // The game can report the two halves of a swap one by one.
  game.sync({ [discIds[6]]: { location: '' } })
  expect(reviewRows()[5]).toMatch(/In the inventory.*Fills an empty slot/)
  expect(
    swapDialog().getByText('Billy will have an empty slot: Disc 6')
  ).toBeTruthy()
  game.sync({ [oldEngine]: { location: '' } })
  expect(reviewRows()[6]).toMatch(/Worn by Jane.*Fills an empty slot/)
  expect(
    swapDialog().getByText('Jane will have an empty slot: W-Engine')
  ).toBeTruthy()
  game.sync({ [discIds[6]]: { location: 'Anby' } })
  expect(progress.textContent).toBe('2 of 7 swaps made.')
  game.sync({ [discIds[6]]: { location: '' } })
  expect(reviewRows()[5]).not.toMatch(/Done/)
  expect(progress.textContent).toBe('1 of 7 swaps made.')

  for (const slot of ['2', '3', '4', '5', '6'] as const)
    game.sync({ [discIds[slot]]: { location: 'Anby' } })
  expect(progress.textContent).toBe('6 of 7 swaps made.')
  game.sync({
    [wengineId]: { location: 'Anby' },
    [oldEngine]: { location: 'Jane' },
  })
  expect(progress.isConnected).toBe(true)
  expect(swapStatus()).toEqual(['Equipped Mine on Anby.'])
  expect(swapDialog().queryByText(/swaps in the game/)).toBeNull()
  expect(
    swapDialog().getByText('Billy now has an empty slot: Disc 6')
  ).toBeTruthy()
  fireEvent.click(swapDialog().getByRole('button', { name: 'Close' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  const button = await screen.findByRole('button', {
    name: 'Equipped Mine',
  })
  expect(button.getAttribute('aria-disabled')).toBe('true')
  fireEvent.click(button)
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('lists a piece again that the Agent takes off, and only what is left when opened again', async () => {
  const { discIds, game } = await openLocked({
    prepare: ({ database, discIds }) => {
      database.discs.set(discIds[3], { location: 'Anby' })
    },
  })
  showSwaps()
  expect(reviewRows()).toHaveLength(6)
  game.sync({
    [discIds[2]]: { location: 'Anby' },
    [discIds[3]]: { location: '' },
  })
  expect(reviewRows()).toHaveLength(7)
  expect(reviewRows()[2]).toMatch(/Slot 3.*In the inventory.*Fills an empty/)
  expect(swapStatus()).toEqual(['1 of 7 swaps made.'])
  fireEvent.click(swapDialog().getByRole('button', { name: 'Close' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  showSwaps()
  expect(reviewRows()).toHaveLength(6)
  expect(reviewRows()[1]).toMatch(/Slot 3/)
  expect(swapStatus()).toEqual(['0 of 6 swaps made.'])
})

it('says what happened to a piece that changed, moved or disappeared', async () => {
  const { discIds, wengineId, oldDisc, oldEngine, game, database } =
    await openLocked({
      prepare: ({ database, discIds, wengineId }) => {
        database.wengines.set(wengineId, { level: 50, modification: 4 })
        database.discs.set(discIds[2], { level: 12 })
      },
    })
  showSwaps()
  const dialog = screen.getByRole('dialog')
  game.sync({
    [discIds[1]]: { location: 'Jane' },
    [discIds[2]]: {
      level: 15,
      substats: [
        { key: 'atk_', upgrades: 2 },
        { key: 'def_', upgrades: 2 },
        { key: 'crit_', upgrades: 2 },
        { key: 'crit_dmg_', upgrades: 3 },
      ],
    },
    [discIds[6]]: null,
    [wengineId]: { level: 60, modification: 5 },
  })
  const rows = reviewRows()
  expect(rows[0]).toMatch(/Now worn by Jane.*Goes to Jane.*Swing Jazz/)
  expect(rows[1]).toMatch(/Was Lv\. 12 when you opened this list.*Level 15/)
  expect(rows[5]).toMatch(/Slot 6.*No longer in the game.*Bloodwing Nocturne/)
  expect(rows[5]).not.toMatch(/Worn by|Goes to|Fills/)
  expect(rows[6]).toMatch(/Was Lv\. 50 when.*Level 60/)
  expect(swapStatus()).toEqual([
    '0 of 7 swaps made. 1 piece is no longer in the game.',
  ])

  game.sync({ [wengineId]: null, [oldEngine]: { phase: 2 } })
  expect(reviewRows()[6]).toMatch(/No longer in the.*Demara Battery Mark II/)
  expect(
    within(swapDialog().getAllByRole('listitem')[6]).getByRole('img', {
      name: 'Demara Battery Mark II',
    })
  ).toBeTruthy()
  game.sync({ [discIds[1]]: { location: 'Anby' }, [oldDisc]: null })
  expect(reviewRows()[0]).toMatch(/Done/)
  expect(screen.getByRole('dialog')).toBe(dialog)
  expect(database.chars.get('Anby')?.equippedDiscs[1]).toBe(discIds[1])
  fireEvent.click(swapDialog().getByRole('button', { name: 'Close' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(screen.getByRole('button', { name: 'Back to search' })).toBeTruthy()
})

it('still ticks a piece whose level the first sync corrects downwards', async () => {
  const { database, discIds, game } = await openLocked({
    connect: false,
    prepare: ({ database, discIds }) => {
      database.discs.set(discIds[2], { level: 12 })
    },
  })
  // Edited while Live Import was off
  localStorage.removeItem('zzzLiveImportEnabled')
  act(() => {
    database.discs.set(discIds[2], { level: 15 })
  })
  localStorage.setItem('zzzLiveImportEnabled', 'true')
  showSwaps()
  game.connect()
  expect(reviewRows()[1]).toMatch(/Was Lv\. 15 when.*Level 12/)
  expect(swapStatus()).toEqual(['0 of 7 swaps made.'])
  game.sync({ [discIds[2]]: { location: 'Anby' } })
  expect(reviewRows()[1]).toMatch(/Done.*Worn by Anby/)
  expect(swapStatus()).toEqual(['1 of 7 swaps made.'])
})

it('keeps a piece listed as gone when a new one takes its ID', async () => {
  const { database, discIds, oldDisc, game } = await openLocked()
  showSwaps()
  const { id, addedDate, ...disc } = database.discs.get(discIds[6])!
  game.sync({ [id]: null, [oldDisc]: null })
  const gone = reviewRows()[5]
  expect(gone).toMatch(/No longer in the game/)
  const substats = disc.substats.map(({ key }) => ({ key, upgrades: 1 }))
  game.sync({
    [id]: { ...disc, location: '', id: 'disc:99', level: 0, substats },
  })
  expect(database.discs.get(id)?.level).toBe(0)
  expect(reviewRows()[5]).toBe(gone)
})

it('follows the swaps that another tab receives, and says that they may be out of date', async () => {
  const { database, discIds, game, view } = await openLocked()
  showSwaps()
  game.emit({
    type: 'lease',
    role: 'standby',
    activeOrigin: 'http://localhost:4200',
    activeClientId: 'client-2',
  })
  expect(swapStatus()).toEqual([
    expect.stringMatching(/Another tab is using Live Import.*out of date/),
    '0 of 7 swaps made.',
  ])
  // A tab opens the inventory again after another tab has saved it.
  const other = new ZzzDatabase(1, database.storage)
  other.discs.set(discIds[1], { location: 'Anby' })
  view.switchDatabase(new ZzzDatabase(1, database.storage))
  expect(swapStatus()).toContain('1 of 7 swaps made.')
  expect(reviewRows()[0]).toMatch(/Done.*Worn by Anby/)

  other.liveImport.unlink()
  view.switchDatabase(new ZzzDatabase(1, database.storage))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

it('says that progress may be out of date for as long as Live Import receives nothing', async () => {
  const { discIds, game } = await openLocked({ connect: false })
  const stale = /paused or disconnected.*out of date/
  showSwaps()
  expect(swapStatus()[0]).toMatch(stale)
  const [warning] = swapDialog().getAllByRole('status')
  game.connect()
  expect(swapStatus()).toEqual(['0 of 7 swaps made.'])
  game.sync({ [discIds[2]]: { location: 'Anby' } })
  expect(swapStatus()).toEqual(['1 of 7 swaps made.'])
  game.disconnect()
  expect(warning.textContent).toMatch(stale)
  expect(reviewRows()).toHaveLength(7)
})

it('keeps the list open when the new W-Engine takes away the target and its results', async () => {
  const { database, discIds, wengineId, key, cannon } = setupCannon()
  const game = await linkGame(database)
  await renderOptimize(database)
  game.connect()
  showSwaps()
  game.sync({
    [cannon]: { location: '' },
    [wengineId]: { location: key },
  })
  expect(swapStatus()).toEqual(['1 of 7 swaps made.'])
  expect(await screen.findByText(/target is unavailable/i)).toBeTruthy()
  expect(reviewRows()).toHaveLength(7)
  for (const id of Object.values(discIds))
    game.sync({ [id]: { location: key } })
  expect(swapStatus()).toEqual(['Equipped Mine on Billy.'])
  fireEvent.click(swapDialog().getByRole('button', { name: 'Close' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(document.activeElement).toBe(
    screen.getByRole('tab', { selected: true })
  )
})

it.each(['Agent', 'database slot', 'lock'] as const)(
  'closes the list with a change of the %s',
  async (change) => {
    const { view } = await openLocked()
    showSwaps()
    if (change === 'Agent') await testUtils.switchAgent('Anby', 'Billy')
    if (change === 'database slot') view.switchDatabase(setupAnby({}).database)
    if (change === 'lock') setLiveImport(false)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    if (change !== 'lock') return
    expect(screen.getByRole('button', { name: equipName('Mine') })).toBeTruthy()
  }
)

/** Everything the open review says about an Agent's own target */
const targetChange = (agent: string) =>
  within(screen.getByRole('dialog')).getByRole('group', { name: agent })
    .textContent
/** The values in it, once they are there */
const number = (text: string) => Number(text.replaceAll(',', ''))
async function targetValues(agent: string) {
  const values = /Before([\d.,]+)After([\d.,]+)Change(.*)$/
  await waitFor(() => expect(targetChange(agent)).toMatch(values))
  const [, change] = targetChange(agent).match(/Change(.*)$/)!
  const [before, after] = targetChange(agent)
    .match(values)!
    .slice(1, 3)
    .map(number)
  expect(change).toMatch(/^([+-][\d.]+|0)%$/)
  expect(change[0]).toBe(after > before ? '+' : after < before ? '-' : '0')
  return { before, after }
}
/** What the Agent's own Optimize page shows for their target */
async function ownPage(key: CharacterKey) {
  fireEvent.click(screen.getByRole('tab', { name: 'Setup' }))
  if (key !== 'Anby') await testUtils.switchAgent('Anby', key)
  // The sheets of an Agent who is open for the first time hide the page.
  await testUtils.shownAgent(key)
  const value = await waitFor(() => {
    return number(
      within(
        screen.getByRole('group', { name: 'Target with equipped gear' })
      ).getByText(/^[\d.,]+$/, { selector: 'strong' }).textContent
    )
  })
  if (key !== 'Anby') await testUtils.switchAgent(key, 'Anby')
  fireEvent.click(screen.getByRole('tab', { name: 'Optimize & Builds' }))
  await screen.findByRole('group', { name: 'Mine' })
  return value
}
const statTarget = (name: 'atk' | 'def' | 'hp') =>
  ({ sheet: 'stat', name, dim: 'final' }) as const

/** Whose gear a saved build takes, in the words of its row */
const taken = (name: string) =>
  within(screen.getByRole('group', { name })).queryByText(/^Takes/)?.textContent
/** Whose gear the best build takes, as its pieces say in order */
const takenFrom = () =>
  within(screen.getByRole('group', { name: 'Best Result' }))
    .queryAllByText(/^From/)
    .map((piece) => within(piece).getByRole('img').getAttribute('alt'))

it('names every Agent a result takes from, and counts a W-Engine', async () => {
  const setup = setupBuild(true)
  const { database, discIds } = setup
  saveResult(setup)
  await renderOptimize(database)
  expect(takenFrom()).toEqual(['Jane', 'Billy', 'Billy'])
  act(() => {
    database.discs.set(discIds[3], { location: 'Lucy' })
  })
  expect(takenFrom()).toEqual(['Jane', 'Billy', 'Lucy', 'Billy'])
})

it('follows a piece to another Agent and back to the inventory without a new search', async () => {
  const setup = setupBuild()
  const { database, discIds, wengineId } = setup
  saveResult(setup)
  database.wengines.set(wengineId, { location: 'Anby' })
  await renderOptimize(database)
  const results = database.generatedBuildList.values[0]
  expect(takenFrom()).toEqual([])
  const move = (location: CharacterKey | '') =>
    act(() => {
      database.discs.set(discIds[1], { location })
    })
  move('Billy')
  expect(takenFrom()).toEqual(['Billy'])
  move('Jane')
  expect(takenFrom()).toEqual(['Jane'])
  act(() => {
    database.wengines.set(wengineId, { location: 'Billy' })
  })
  expect(takenFrom()).toEqual(['Billy', 'Jane'])
  move('Anby')
  expect(takenFrom()).toEqual(['Billy'])
  act(() => {
    database.wengines.set(wengineId, { location: '' })
  })
  expect(takenFrom()).toEqual([])
  expect(database.generatedBuildList.values[0]).toBe(results)
})

it('takes nothing any more once the build is equipped, until that is undone', async () => {
  await openBuild(true)
  expect(takenFrom()).toEqual(['Jane', 'Billy', 'Billy'])
  equip()
  fireEvent.click(confirmEquip())
  await screen.findByText(/Equipped the best result on Anby/)
  expect(takenFrom()).toEqual([])
  fireEvent.click(
    screen.getByRole('button', { name: /undo.*the best result/i })
  )
  await waitFor(() => expect(takenFrom()).toEqual(['Jane', 'Billy', 'Billy']))
})

it('follows the game while the inventory is locked', async () => {
  const { database, discIds, oldDisc, game } = await openLocked()
  expect(database.canEditInventory()).toBe(false)
  expect(takenFrom()).toEqual(['Jane', 'Billy', 'Billy'])
  game.sync({
    [discIds[1]]: { location: 'Anby' },
    [oldDisc]: { location: 'Billy' },
  })
  expect(takenFrom()).toEqual(['Jane', 'Billy'])
})

it('says what a saved build takes, also if it has empty slots', async () => {
  const { database, discIds } = setupBuild(true)
  database.generatedBuildList.saveBuild({
    agent: 'Anby',
    name: 'Mine',
    gear: { discIds: { ...discIds, 6: undefined }, wengineId: undefined },
  })
  await renderOptimize(database)
  expect(taken('Mine')).toBe('Takes 1 from Billy')
  act(() => {
    database.discs.remove(discIds[1])
  })
  expect(taken('Mine')).toBeUndefined()
})

it('compares the targets of everyone whose gear changes, as their own pages show them', async () => {
  const setup = setupBuild(true)
  const { database } = setup
  saveMine(setup)
  for (const key of ['Billy', 'Jane'] as const) {
    database.teams.getOrCreate(key)
    database.teams.setTargetHit(key, statTarget('atk'))
  }
  await renderOptimize(database)
  const agents = ['Anby', 'Billy', 'Jane'] as const
  const shown: Record<string, number> = {}
  for (const key of agents) shown[key] = await ownPage(key)
  const saved = database.exportZOOD()
  review()
  const groups = within(screen.getByRole('dialog')).getAllByRole('group')
  expect(groups).toHaveLength(3)
  const after: Record<string, number> = {}
  for (const key of agents) {
    const values = await targetValues(key)
    expect(values.before).toBe(shown[key])
    expect(values.after).not.toBe(values.before)
    after[key] = values.after
  }
  expect(targetChange('Anby')).toMatch(/^Anby.*DMG.*Turbo Volt/)
  expect(targetChange('Billy')).toMatch(/^Billy.*ATK/)
  expect(database.exportZOOD()).toEqual(saved)
  fireEvent.click(confirmEquip())
  await screen.findByText(/Equipped Mine on Anby/)
  for (const key of agents) expect(await ownPage(key)).toBe(after[key])
})

it('includes the changes of everyone in the same squad', async () => {
  const setup = setupBuild(true)
  const { database } = setup
  // Its buff counts for the whole squad while a Support Agent wears it.
  const wengineId = database.wengines.new({
    ...initialWengine('UnfetteredGameBall'),
    location: 'Nicole',
  })
  saveMine({ ...setup, wengineId })
  const { teams } = database
  teams.getOrCreate('Billy')
  teams.setTeammate('Billy', 'Nicole', 0)
  teams.setTeammate('Billy', 'Anby', 1)
  const hit = (name: string, dim: string, count: number) => ({
    ref: { sheet: 'Billy' as const, name, dim },
    count,
  })
  teams.setTargetHits('Billy', [
    hit('standardDmgInst', 'standardDmg', 3),
    hit('anomalyDmgInst', 'anomalyDmg', 2),
  ])
  teams.setConditional(
    'Billy',
    'UnfetteredGameBall',
    'anomaly_counter',
    'Nicole',
    null,
    1
  )
  teams.getOrCreate('Nicole')
  teams.setTeammate('Nicole', 'Billy', 0)
  teams.setTargetHit('Nicole', statTarget('atk'))
  await renderOptimize(database)
  const shown = await ownPage('Billy')
  review()
  const billy = await targetValues('Billy')
  const nicole = await targetValues('Nicole')
  expect(billy.before).toBe(shown)
  expect(targetChange('Billy')).toMatch(/Total DMG/)
  fireEvent.click(confirmEquip())
  await screen.findByText(/Equipped Mine on Anby/)
  expect(await ownPage('Billy')).toBe(billy.after)
  expect(await ownPage('Nicole')).toBe(nicole.after)
})

it('compares only the Agent if the build takes nothing from others', async () => {
  const { database, discIds, wengineId } = setupBuild()
  // An empty slot, so that there is a review.
  database.generatedBuildList.saveBuild({
    agent: 'Anby',
    name: 'Mine',
    gear: { discIds: { ...discIds, 6: undefined }, wengineId },
  })
  database.discs.set(discIds[2], { location: 'Anby' })
  await renderOptimize(database)
  review()
  expect(within(screen.getByRole('dialog')).getAllByRole('group')).toHaveLength(
    1
  )
  await targetValues('Anby')
})

it('has no number for an Agent whose player chose no target', async () => {
  const setup = setupBuild(true)
  setup.database.wengines.set(setup.wengineId, { location: '' })
  // The squad is saved, but not a target.
  setup.database.teams.getOrCreate('Billy')
  saveMine(setup)
  await renderOptimize(setup.database)
  review()
  const dialog = within(screen.getByRole('dialog'))
  expect(dialog.getAllByRole('group')).toHaveLength(1)
  expect(dialog.getByText('No target chosen: Billy')).toBeTruthy()
  await targetValues('Anby')
  expect(reviewRows()[0]).toMatch(/Worn by Billy/)
})

it('has a value for the recommended target of the Agent on the page', async () => {
  const setup = setupBuild(true)
  saveMine(setup)
  setup.database.teams.setTargetHits('Anby', [])
  await renderOptimize(setup.database)
  const shown = await ownPage('Anby')
  review()
  expect((await targetValues('Anby')).before).toBe(shown)
})

it('says in words that a target is lost with its W-Engine, or never worked', async () => {
  const setup = setupBuild(true)
  const { database } = setup
  const wengineId = database.wengines.new({
    ...initialWengine('CannonRotor'),
    location: 'Billy',
  })
  saveMine({ ...setup, wengineId })
  database.discs.set(setup.discIds[2], { location: 'Jane' })
  for (const key of ['Billy', 'Jane'] as const) {
    database.teams.getOrCreate(key)
    database.teams.setTargetHit(key, {
      sheet: 'CannonRotor',
      name: 'damage',
      dim: 'standardDmg',
    })
  }
  await renderOptimize(database)
  review()
  await waitFor(() => {
    expect(targetChange('Billy')).toMatch(/no longer works after the swaps/)
    expect(targetChange('Jane')).toMatch(/didn’t work before the swaps/)
  })
  expect(targetChange('Jane')).not.toMatch(/no longer/)
  for (const key of ['Billy', 'Jane'])
    expect(targetChange(key)).not.toMatch(/BeforeAfter|%/)
})

it('has no number for a side without gear', async () => {
  const setup = setupBuild()
  const { database, discIds } = setup
  database.discs.set(discIds[1], { location: 'Billy' })
  database.teams.getOrCreate('Billy')
  database.teams.setTargetHit('Billy', statTarget('hp'))
  saveMine(setup)
  await renderOptimize(database)
  review()
  await waitFor(() => {
    expect(targetChange('Anby')).toMatch(/BeforeNo gearAfter[\d.,]+$/)
    expect(targetChange('Billy')).toMatch(/Before[\d.,]+AfterNo gear$/)
  })
})

/** Anby's result takes a disc from this Agent, whose sheet nothing else loads. */
function takeFrom(key: CharacterKey) {
  const setup = setupBuild(true)
  setup.database.discs.set(setup.discIds[1], { location: key })
  setup.database.teams.getOrCreate(key)
  setup.database.teams.setTargetHit(key, statTarget('atk'))
  saveMine(setup)
  return setup
}
const settle = () =>
  act(async () => {
    await vi.dynamicImportSettled()
    await new Promise((resolve) => setTimeout(resolve, 300))
  })

it('calculates nothing before a review opens or after it closes', async () => {
  const { database } = takeFrom('Lucy')
  // The first sheet of the review is the one of the Agent on the page.
  await renderOptimize(database)
  await settle()
  expect(loadedSheetEntries('Lucy')).toBeUndefined()
  review()
  expect(targetChange('Lucy')).toMatch(/Before…After…$/)
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await settle()
  expect(loadedSheetEntries('Lucy')).toBeUndefined()

  review()
  fireEvent.click(confirmEquip())
  expect(await screen.findByText(/Equipped Mine on Anby/)).toBeTruthy()
  await settle()
  expect(loadedSheetEntries('Lucy')).toBeUndefined()
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('announces the values once and leaves the focus where it is', async () => {
  const { database } = takeFrom('Koleda')
  await renderOptimize(database)
  const saved = database.storage.entries
  review()
  const cancel = screen.getByRole('button', { name: 'Cancel' })
  expect(document.activeElement).toBe(cancel)
  const live = screen
    .getByRole('dialog')
    .querySelector<HTMLElement>('[aria-live="polite"]')!
  expect(live.textContent).toBe('')
  const announced: (string | null)[] = []
  const observer = new MutationObserver(() => announced.push(live.textContent))
  observer.observe(live, {
    childList: true,
    characterData: true,
    subtree: true,
  })
  onTestFinished(() => observer.disconnect())
  await targetValues('Koleda')
  await settle()
  expect(announced).toEqual(['The values before and after are ready.'])
  expect(document.activeElement).toBe(cancel)
  expect(database.storage.entries).toEqual(saved)
})

it('says that values could not be calculated, and still equips the build', async () => {
  const sheet = '../../../../libs/zzz/formula/src/data/char/sheets/Piper.ts'
  vi.doMock(sheet, () => {
    throw new Error('Failed to fetch')
  })
  onTestFinished(() => {
    vi.doUnmock(sheet)
  })
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
  onTestFinished(() => logged.mockRestore())
  const { database, discIds } = takeFrom('Piper')
  await renderOptimize(database)
  review()
  await waitFor(() =>
    expect(targetChange('Piper')).toMatch(/could not be calculated/)
  )
  await targetValues('Anby')
  fireEvent.click(confirmEquip())
  expect(await screen.findByText(/Equipped Mine on Anby/)).toBeTruthy()
  expect(database.chars.get('Anby')?.equippedDiscs).toEqual(discIds)
})

it('keeps the values from when the list opened while swaps are made in the game', async () => {
  const { database, discIds, oldDisc, game } = await openLocked({
    prepare: ({ database }) => {
      database.teams.getOrCreate('Billy')
      database.teams.setTargetHit('Billy', statTarget('atk'))
    },
  })
  const saved = database.storage.entries
  showSwaps()
  const billy = await targetValues('Billy')
  const anby = await targetValues('Anby')
  expect(screen.getByText('No target chosen: Jane')).toBeTruthy()
  expect(database.storage.entries).toEqual(saved)
  game.sync({
    [discIds[1]]: { location: 'Anby' },
    [oldDisc]: { location: 'Billy' },
  })
  game.sync({ [discIds[6]]: { location: 'Anby' } })
  expect(swapStatus()).toEqual(['2 of 7 swaps made.'])
  await settle()
  expect(await targetValues('Billy')).toEqual(billy)
  expect(await targetValues('Anby')).toEqual(anby)
})

// Tests that use this file's own modules go above, as this makes them outdated.
it('says that progress may be out of date in an outdated tab', async () => {
  const { database } = await openLocked()
  showSwaps()
  expect(swapStatus()).toEqual(['0 of 7 swaps made.'])
  localStorage.setItem('zzz_db_ver', '10')
  await act(async () => {
    expect(database.isCurrent()).toBe(false)
  })
  expect(swapStatus()[0]).toMatch(/out of date/)
})

const pickFreeDisc = async () => {
  fireEvent.click(screen.getByRole('tab', { name: 'Setup' }))
  return openSwap(/slot 4/)
}
const swapFreeDisc = () =>
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: /Astral Voice/,
    })
  )
it.each<[string, () => unknown, () => unknown]>([
  ['a swap by hand', pickFreeDisc, swapFreeDisc],
  ['equipping a build', () => {}, equip],
  [
    'undoing it',
    equip,
    () =>
      fireEvent.click(
        screen.getByRole('button', { name: /undo.*the best result/i })
      ),
  ],
  [
    'saving search results',
    () => {},
    async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Run again' }))
      await screen.findByRole('button', { name: 'Retry' })
    },
  ],
])(
  'leaves it to the app to explain why an outdated tab refuses %s',
  async (_, prepare, use) => {
    // A tab stays outdated until a reload, so give this one its own modules.
    vi.resetModules()
    const { database } = await openBuild(
      false,
      await import('./optimizeTestUtils.js')
    )
    await prepare()
    const before = database.storage.entries
    localStorage.setItem('zzz_db_ver', '10')
    await act(async () => {
      await use()
    })
    expect(database.isCurrent()).toBe(false)
    expect(database.storage.entries).toEqual(before)
    expect(screen.queryByRole('alert')).toBeNull()
  }
)
