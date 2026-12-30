import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { objKeyMap } from '@zenless-companion/common/util'
import {
  allDiscSlotKeys,
  discSlotToMainStatKeys,
} from '@zenless-companion/zzz/consts'
import { type BuildGear, initialWengine } from '@zenless-companion/zzz/db'
import { afterEach, expect, it, vi } from 'vitest'
import { SolverWorker } from '../../../../tools/testing/SolverWorker'
import {
  renderOptimize,
  setupAnby,
  switchAgent,
  targetTurboVolt,
} from './optimizeTestUtils'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** Anby wears level 0 discs. Levels 12 and 15 are in the inventory. */
function setup() {
  const { database, configId } = setupAnby({
    levelLow: 0,
    optWengine: true,
    useEquipped: true,
    useEquippedWengine: true,
  })
  targetTurboVolt(database)
  const wengineId = database.wengines.new({
    ...initialWengine('DemaraBatteryMarkII'),
    location: 'Anby',
  })
  const addGear = (level: number, location: 'Anby' | ''): BuildGear => ({
    wengineId,
    discIds: objKeyMap(allDiscSlotKeys, (slotKey) =>
      database.discs.new({
        slotKey,
        setKey: Number(slotKey) <= 4 ? 'AstralVoice' : 'BloodwingNocturne',
        rarity: 'S',
        level,
        mainStatKey: discSlotToMainStatKeys[slotKey][0],
        substats: [
          { key: 'pen', upgrades: 1 },
          { key: 'def_', upgrades: 1 },
          { key: 'crit_dmg_', upgrades: 1 + level / 3 },
        ],
        location,
        lock: false,
        trash: false,
      })
    ),
  })
  const worn = addGear(0, 'Anby')
  const good = addGear(12, '')
  const best = addGear(15, '')
  /** Results of an older search. Their scores fit no target of today. */
  const setResults = (...gear: BuildGear[]) =>
    database.optConfigs.newOrSetGeneratedBuildList(configId, {
      buildDate: 1,
      builds: gear.map((gear, i) => ({ ...gear, value: 7 - i })),
    })
  const save = (name: string, gear: BuildGear) =>
    database.generatedBuildList.saveBuild({ agent: 'Anby', name, gear })
  return { database, configId, worn, good, best, setResults, save }
}

const row = (name: string) => screen.getByRole('group', { name })
const text = (name: string) => row(name).textContent!
const click = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole('button', { name }))
/** The rows below the best build have the button in their details. */
function compareWith(name: string) {
  const expand = screen.queryByRole('button', { name: `Expand ${name}` })
  if (expand) fireEvent.click(expand)
  click(`Use as baseline (${name})`)
}
const number = (text = '') => Number(text.replaceAll(',', ''))
/** What a saved build scores now. */
const score = (name: string) =>
  number(text(name).match(/(?:DMG|HP) ([\d.,]+)/)?.[1])
/** The change from the baseline's score, and the score if it is next to that. */
function comparison(name: string, baseline: string) {
  const [, value, change] =
    text(name).match(
      new RegExp(`(?:(?:DMG|HP) ([\\d.,]+))?([+-]?[\\d.]+)% vs ${baseline}`)
    ) ?? []
  expect(change, text(name)).toBeDefined()
  return { value: number(value), change: Number(change) }
}
const percent = (value: number, base: number) => (value / base - 1) * 100

it('always shows the stat comparison and names the button that changes its baseline', async () => {
  const { database, best, good, setResults } = setup()
  setResults(best, good)
  await renderOptimize(database)
  const first = within(row('Selected build · Best Result'))
  const pin = first.getByRole('button', {
    name: 'Use as baseline (the best result)',
  })
  expect(pin.textContent).toBe('Use as baseline')
  const comparison = () =>
    within(
      screen.getByRole('region', { name: 'Best Result details' })
    ).getByRole('list', { name: 'Changed stats vs equipped' })
  expect(comparison()).toBeTruthy()
  fireEvent.click(pin)
  expect(pin.textContent).toBe('Baseline')
  expect(comparison()).toBeTruthy()
  expect(pin.getAttribute('aria-disabled')).toBe('true')
  // Only the button above the results goes back.
  fireEvent.click(pin)
  expect(pin.textContent).toBe('Baseline')
  click('Compare with equipped')
  expect(pin.textContent).toBe('Use as baseline')
  expect(first.queryByRole('button', { name: /^(Compare|Review)/ })).toBeNull()
})

it('marks a different copy in Disc 4 against equipped gear even when the baseline changes', async () => {
  const { database, worn, best, setResults } = setup()
  const replacement = best.discIds['4']!
  setResults({ ...worn, discIds: { ...worn.discIds, '4': replacement } }, best)
  await renderOptimize(database)
  const result = () => within(row('Selected build · Best Result'))
  const gear = () =>
    within(result().getByRole('list', { name: 'Selected gear' }))
  const checkSwap = () => {
    expect(gear().getByText('Swap').closest('li')).toBe(
      gear().getByText('Disc 4').closest('li')
    )
    expect(gear().getAllByText('Same')).toHaveLength(6)
  }
  checkSwap()
  compareWith('build 2')
  click('Expand the best result')
  checkSwap()
  act(() => {
    database.discs.set(replacement, { location: 'Anby' })
  })
  expect(result().getByText('Equipped')).toBeTruthy()
  expect(gear().queryByText('Swap')).toBeNull()
  expect(gear().queryByText('Same')).toBeNull()
  click('Compare with equipped')
  expect(text('Selected build · Best Result')).not.toMatch(
    /stat changes|Changed stats/
  )
})

it('compares completed sets against one baseline and shows the score gap across ties', async () => {
  const { database, configId, good, best } = setup()
  database.discs.set(good.discIds['2']!, { setKey: 'SwingJazz' })
  database.discs.set(good.discIds['5']!, { setKey: 'SwingJazz' })
  const variant = (...slots: (keyof BuildGear['discIds'])[]) => ({
    ...best,
    discIds: {
      ...best.discIds,
      ...Object.fromEntries(slots.map((slot) => [slot, good.discIds[slot]])),
    },
  })
  database.optConfigs.newOrSetGeneratedBuildList(configId, {
    buildDate: 1,
    builds: [
      { ...best, value: 534.37 },
      { ...variant('5'), value: 534.37 },
      { ...variant('2'), value: 525.38 },
      { ...variant('2', '5'), value: 525.38 },
      { ...variant('2', '6'), value: 525.38 },
    ],
  })
  await renderOptimize(database)
  for (const number of [1, 2, 3, 4, 5]) {
    const title = number === 1 ? 'Best Result' : `Build ${number}`
    expect(
      within(row(title))
        .getByText(number === 1 ? 'Best' : title, { selector: 'span' })
        .closest('.sr-only')
    ).toBeNull()
  }
  expect(text('Best Result')).toContain('Tied with build 2')
  expect(text('Build 3')).toContain('Tied with builds 4 and 5')
  expect(text('Build 4')).toContain('Tied with build 3')
  // A 4p set and two single discs yield just the 4p icon.
  const second = within(row('Build 2')).getByRole('list', { name: 'Sets' })
  expect(within(second).getAllByRole('img')).toHaveLength(1)
  expect(
    within(second).getByRole('img', { name: '4p set · Astral Voice' })
  ).toBeTruthy()
  expect(text('Build 4')).toContain('Changed set · 2p set · Astral Voice')
  expect(text('Build 4')).toContain('Changed set · 2p set · Swing Jazz')
  compareWith('build 3')
  expect(text('Build 4')).not.toContain('Changed set · 2p set · Astral Voice')
  expect(text('Build 4')).toContain('Changed set · 2p set · Swing Jazz')
  expect(text('Build 4')).toContain('0% vs build 3')
  compareWith('the best result')
  expect(screen.getByTitle('vs best').textContent).toContain('Previous vs best')
  expect(text('Build 2')).toContain('0% vs the best result')
  for (const number of [3, 4, 5])
    expect(text(`Build ${number}`)).toContain('-1.7% vs the best result')
})

it('compares previous results with equipped gear using the current target even when pinned', async () => {
  const { database, worn, best, setResults } = setup()
  // The old ranking (7 then 6) is the reverse of the current target's ranking.
  setResults(worn, best)
  await renderOptimize(database)
  const equipped = (name: string) =>
    row(name).querySelector('[data-slot="vs-equipped"]')?.textContent
  expect(screen.queryByText('vs best')).toBeNull()
  expect(screen.getByText(/Current DMG/)).toBeTruthy()
  expect(equipped('Best Result')).toMatch(/^0% vs equipped/)
  const gain = equipped('Build 2')
  expect(gain).toMatch(/^\+[\d.]+% vs equipped/)
  compareWith('build 2')
  expect(text('Best Result')).toContain('+16.7% vs build 2')
  expect(equipped('Best Result')).toMatch(/^0% vs equipped/)
  expect(equipped('Build 2')).toBe(gain)
})

it('compares older results and saved builds both ways, with the target of now', async () => {
  const { database, good, best, setResults, save } = setup()
  setResults(best, good)
  save('Good', good)
  save('Best', best)
  await renderOptimize(database)

  const check = () => {
    compareWith('Good')
    const saved = comparison('Best', 'Good')
    const base = score('Good')
    expect(saved.value).toBeGreaterThan(base)
    expect(saved.change).toBeCloseTo(percent(saved.value, base), 0)
    // The table has one column for it, also for the closed results.
    expect(screen.getByTitle('vs Good')).toBeTruthy()
    expect(comparison('Best Result', 'Good').change).toBe(saved.change)
    expect(comparison('Build 2', 'Good').change).toBe(0)
    expect(text('Selected build · Best Result')).toMatch(/All slots changed/)
    expect(text('Good')).not.toMatch(/vs |slot changes|slots changed/i)

    compareWith('the best result')
    expect(comparison('Best', 'the best result')).toMatchObject({ change: 0 })
    const back = comparison('Good', 'the best result')
    expect(back.value).toBe(base)
    expect(back.change).toBeCloseTo(percent(base, saved.value), 0)
    expect(text('Good')).toMatch(/All slots changed/)
    return saved
  }
  const damage = check()
  // Results of one search still compare the scores of that search.
  expect(text('Build 2')).toMatch(/-14.3% vs the best result/)
  act(() => {
    database.teams.setTargetHit('Anby', {
      sheet: 'stat',
      name: 'hp',
      dim: 'final',
    })
  })
  expect(check().value).not.toBe(damage.value)
})

it('keeps a saved build as the baseline through a search, and a result only until then', async () => {
  vi.stubGlobal('Worker', SolverWorker)
  const { database, configId, best, setResults, save } = setup()
  setResults(best)
  save('Mine', best)
  await renderOptimize(database)
  const results = database.optConfigs.get(configId)!.generatedBuildListId!
  const search = async () => {
    const run = database.generatedBuildList.get(results)
    click(/^(optimize|run again)$/i)
    await waitFor(() =>
      expect(database.generatedBuildList.get(results)).not.toBe(run)
    )
  }
  compareWith('the best result')
  expect(screen.getByText('Comparing with the best result.')).toBeTruthy()
  compareWith('Mine')
  expect(screen.getByText('Comparing with Mine.')).toBeTruthy()
  expect(screen.queryByText('Comparing with the best result.')).toBeNull()

  await search()
  await waitFor(() => expect(screen.queryByText(/previous search/)).toBeNull())
  expect(screen.getByText('Comparing with Mine.')).toBeTruthy()
  // The search finds the saved gear, which is the best there is.
  expect(text('Best Result')).toMatch(/0% vs Mine/)
  expect(text('Build 2')).toMatch(/-[\d.]+% vs Mine/)

  compareWith('build 2')
  expect(text('Mine')).toMatch(/\+[\d.]+% vs build 2/)
  await search()
  await waitFor(() => expect(text('Mine')).toMatch(/vs equipped/))
  expect(screen.queryByText(/^Comparing with/)).toBeNull()
})

it('returns to the equipped gear once the baseline is deleted, or by keyboard', async () => {
  const { database, good, best, setResults, save } = setup()
  setResults(best)
  save('Mine', good)
  await renderOptimize(database)
  compareWith('Mine')
  const back = screen.getByRole('button', { name: 'Compare with equipped' })
  act(() => back.focus())
  fireEvent.click(back)
  expect(screen.queryByText(/^Comparing with/)).toBeNull()
  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: 'Use as baseline (Mine)' })
  )
  compareWith('Mine')
  click('Delete Mine')
  fireEvent.click(
    within(await screen.findByRole('alertdialog')).getByRole('button', {
      name: 'Delete',
    })
  )
  expect(screen.queryByText(/^Comparing with/)).toBeNull()
  expect(text('Best Result')).not.toMatch(/vs Mine/)
  // It can get the ID of the deleted build, but it isn't that build.
  act(() => {
    save('Another', best)
  })
  expect(screen.queryByText(/^Comparing with/)).toBeNull()
  expect(text('Another')).toMatch(/vs equipped/)
})

it('follows a baseline that is renamed or loses a piece, but not to another Agent', async () => {
  const { database, good, best, setResults, save } = setup()
  setResults(good)
  save('Mine', best)
  save('Twin', best)
  await renderOptimize(database)
  compareWith('Mine')
  const details = within(
    await screen.findByRole('region', { name: 'Best Result details' })
  )
  expect(
    details.getByRole('list', { name: 'Changed stats vs Mine' })
  ).toBeTruthy()
  click('Rename Mine')
  const dialog = within(await screen.findByRole('dialog'))
  fireEvent.change(dialog.getByRole('textbox', { name: 'Name' }), {
    target: { value: 'Boss' },
  })
  fireEvent.click(dialog.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(screen.getByText('Comparing with Boss.')).toBeTruthy()
  expect(
    details.getByRole('list', { name: 'Changed stats vs Boss' })
  ).toBeTruthy()

  const before = comparison('Best Result', 'Boss')
  const base = score('Boss')
  act(() => {
    save('Whole', { ...best, wengineId: undefined })
  })
  act(() => {
    database.discs.remove(best.discIds[4]!)
  })
  expect(text('Boss')).toMatch(/Empty: Disc 4/)
  const after = comparison('Best Result', 'Boss')
  expect(score('Boss')).toBeLessThan(base)
  expect(after.value).toBe(before.value)
  expect(comparison('Twin', 'Boss').change).toBe(0)
  expect(text('Whole')).toMatch(/W-Engine changed.*No slot changes/)

  database.chars.getOrCreate('Billy')
  await switchAgent('Anby', 'Billy')
  await waitFor(() => expect(screen.queryByText(/^Comparing with/)).toBeNull())
  await switchAgent('Billy', 'Anby')
  fireEvent.click(await screen.findByRole('tab', { name: /Optimize & Builds/ }))
  await waitFor(() => expect(text('Best Result')).toMatch(/Unknown metric/))
  expect(screen.queryByText(/^Comparing with/)).toBeNull()
})

it('keeps the saved calculation sheet open as its comparison changes', async () => {
  const { database, good, best, save } = setup()
  save('Good', good)
  save('Best', best)
  await renderOptimize(database)
  click('Expand Best')
  const name = 'Full calculation sheet for Best'
  click(name)
  const expanded = () =>
    screen.getByRole('button', { name }).getAttribute('aria-expanded')
  await waitFor(() => expect(expanded()).toBe('true'))
  // The row itself only has icons of the gear.
  expect(
    within(screen.getByRole('region', { name: 'Best details' })).getAllByRole(
      'img',
      { name: 'Disc Piece Image' }
    )
  ).toHaveLength(6)

  click('Use as baseline (Good)')
  expect(
    screen.getByRole('list', { name: 'Changed stats vs Good' })
  ).toBeTruthy()
  expect(expanded()).toBe('true')
  click('Compare with equipped')
  expect(expanded()).toBe('true')
})

it('returns focus to the selected row when the pinned row has closed', async () => {
  const { database, best, good, setResults } = setup()
  setResults(best, good)
  await renderOptimize(database)
  compareWith('the best result')
  click('Expand build 2')
  click('Compare with equipped')
  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: 'Collapse build 2' })
  )
  click('Collapse build 2')
  expect(screen.queryByRole('group', { name: /^Selected build/ })).toBeNull()
})
