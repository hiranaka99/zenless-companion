import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { hitGoalSetup } from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import { calculateAgent } from '@zenless-companion/zzz/formula-ui'
import PagePlan from '@zenless-companion/zzz/page-plan'
import { expect, it } from 'vitest'
import { addDisc } from './gearTestUtils'
import { measurePenDisc } from './goalTestUtils'
import { setupAnby, targetTurboVolt, testApp } from './optimizeTestUtils'

it('keeps the linked copy visible when the upgrade step has keyboard focus', async () => {
  const app = await testApp()
  const { database } = setupAnby({ allowRainbow: true })
  database.enableFormulaValidation(validation)
  targetTurboVolt(database)
  database.chars.set('Anby', { basic: 1 })
  database.plans.put({
    ...database.chars.get('Anby')!,
    agent: 'Anby',
    basic: 2,
  })
  // The linked copy would normally be beyond the first page.
  const copies = Array.from({ length: 21 }, () => addDisc(database, '2'))
  const id = copies.at(-1)!
  database.discs.set(id, { level: 1 })
  database.optimizationGoals.put({
    ...hitGoalSetup(
      database,
      'Anby',
      database.teams.get('Anby')!.frames[0].ref
    ),
    minimum: 1,
  })
  render(
    app(
      database,
      <PagePlan />,
      `/plan?goal=Anby&gear=disc&copy=${id}&planned=1&step=basic`
    )
  )
  const results = await screen.findByRole('list', { name: 'Unfinished discs' })
  expect(results.firstElementChild?.textContent).toContain('Lv. 1/15')
  expect(results.textContent).not.toContain(id)
  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: /Basic Attack 1 → 2/ })
  )
})

it('shows a single finished value when every remaining roll gives the same hit, then follows the real level', async () => {
  const app = await testApp()
  const { database } = setupAnby({ allowRainbow: true })
  database.enableFormulaValidation(validation)
  targetTurboVolt(database)
  const substats = (hp: number) => [
    { key: 'hp' as const, upgrades: hp },
    { key: 'hp_' as const, upgrades: 2 },
    { key: 'def' as const, upgrades: 2 },
    { key: 'def_' as const, upgrades: 2 },
  ]
  const id = addDisc(database, '2', {
    location: 'Anby',
    level: 15,
    substats: substats(3),
  })
  const minimum = (await calculateAgent(database, 'Anby'))!.value!
  database.discs.set(id, { level: 12, substats: substats(2) })
  database.optimizationGoals.put({
    ...hitGoalSetup(
      database,
      'Anby',
      database.teams.get('Anby')!.frames[0].ref
    ),
    minimum,
  })
  render(app(database, <PagePlan />, '/plan?goal=Anby'))
  fireEvent.click(
    await screen.findByRole('button', { name: 'Level owned discs' })
  )
  expect(await screen.findByText('1 of 1 can reach the goal')).toBeTruthy()
  expect(screen.getByText('Goal chance 100%')).toBeTruthy()
  expect(screen.getByRole('group', { name: 'Slot 2 · Equipped' })).toBeTruthy()
  expect(screen.queryByRole('group', { name: 'To level' })).toBeNull()
  expect(screen.getByText(/Finished value/)).toBeTruthy()
  expect(screen.queryByText('Reached')).toBeNull()
  act(() => {
    database.discs.set(id, { level: 15, substats: substats(3) })
  })
  expect(await screen.findByText('Reached')).toBeTruthy()
  expect(screen.queryByText(/Finished value/)).toBeNull()
  expect(await screen.findByText(/No unfinished discs/)).toBeTruthy()
})

it('separates fourth-stat odds for meeting the minimum from beating the equipped build', async () => {
  const app = await testApp()
  const { database } = setupAnby({ allowRainbow: true })
  database.enableFormulaValidation(validation)
  const ref = { sheet: 'stat', name: 'pen', dim: 'final' } as const
  database.teams.setTargetHit('Anby', ref)
  const { minimum } = await measurePenDisc(database)
  addDisc(database, '1', {
    substats: [
      { key: 'atk', upgrades: 1 },
      { key: 'atk_', upgrades: 1 },
      { key: 'crit_', upgrades: 1 },
    ],
  })
  database.optimizationGoals.put({
    ...hitGoalSetup(database, 'Anby', ref),
    minimum,
  })
  render(app(database, <PagePlan />, '/plan?goal=Anby&gear=disc'))
  const list = await screen.findByRole('list', { name: 'Unfinished discs' })
  // Revealing PEN improves the empty slot. Meeting the goal then needs
  // two or more of the four remaining rolls to land on PEN.
  expect(list.textContent).toContain('Goal chance 0%–26%')
  expect(list.textContent).toContain('Best fourth substat for the goal · PEN')
  expect(list.textContent).toContain('Chance to improve 0%–100%')
  expect(list.textContent).not.toContain('odds unknown')
})

it('checks unfinished copies outside the level range, follows real rolls and protection, and leaves gear untouched', async () => {
  const app = await testApp()
  const { database } = setupAnby({
    allowRainbow: true,
    useEquipped: true,
    levelLow: 15,
  })
  database.enableFormulaValidation(validation)
  database.chars.getOrCreate('Billy')
  database.chars.getOrCreate('Nicole')
  database.teams.setTeammate('Anby', 'Nicole', 0)
  targetTurboVolt(database)
  const substats = [
    { key: 'crit_' as const, upgrades: 1 },
    { key: 'crit_dmg_' as const, upgrades: 1 },
    { key: 'pen' as const, upgrades: 1 },
  ]
  const worn = addDisc(database, '2', { location: 'Anby', substats })
  const spare = addDisc(database, '2')
  addDisc(database, '1', { location: 'Billy' })
  addDisc(database, '1', { location: 'Nicole' })
  addDisc(database, '3', { level: 15 })
  database.optimizationGoals.put({
    ...hitGoalSetup(
      database,
      'Anby',
      database.teams.get('Anby')!.frames[0].ref
    ),
    minimum: 1,
  })
  const before = structuredClone(database.discs.values)
  render(app(database, <PagePlan />, '/plan?goal=Anby'))
  fireEvent.click(
    await screen.findByRole('button', { name: 'Level owned discs' })
  )
  expect(await screen.findByText('3 of 3 can reach the goal')).toBeTruthy()
  const list = within(screen.getByRole('list', { name: 'Unfinished discs' }))
  expect(list.getByText('Worn by Billy', { exact: false })).toBeTruthy()
  expect(list.queryByText('Worn by Nicole', { exact: false })).toBeNull()
  const proposal = list.getByRole('group', { name: 'To level' })
  const swap = proposal.closest('li')!
  expect(within(proposal).getByText('Unequipped')).toBeTruthy()
  expect(
    within(swap).getByRole('group', { name: 'Slot 2 · Equipped' })
  ).toBeTruthy()
  expect(swap.querySelectorAll('img')).toHaveLength(2)
  expect(swap.textContent).not.toContain(spare)
  expect(swap.textContent).not.toContain(worn)
  expect(list.getByRole('group', { name: 'Slot 1 · Empty slot' })).toBeTruthy()
  expect(list.queryByText('New substat odds unknown')).toBeNull()
  expect(list.getAllByText('Goal chance 100%')).toHaveLength(3)
  expect(database.discs.values).toEqual(before)
  act(() => {
    database.charMeta.set('Billy', { keepGear: true })
    database.discs.set(worn, {
      level: 3,
      substats: [...substats, { key: 'anomProf', upgrades: 1 }],
    })
  })
  expect(await screen.findByText('2 of 2 can reach the goal')).toBeTruthy()
  const refreshed = within(
    screen.getByRole('list', { name: 'Unfinished discs' })
  )
  expect(refreshed.queryByText('New substat odds unknown')).toBeNull()
  expect(refreshed.queryByText(/Worn by Billy/)).toBeNull()
  expect(refreshed.getAllByText('Goal chance 100%')).toHaveLength(2)
  // The chance to improve shows only where it says something else.
  expect(refreshed.queryByText(/Chance to improve/)).toBeNull()
  const range = refreshed.getAllByText(/^Range /)[0].textContent
  const [, best] = range
    .replace(/,/g, '')
    .match(/[\d.]+/g)!
    .map(Number)
  act(() => {
    database.optimizationGoals.put({
      ...database.optimizationGoals.get().goals[0],
      minimum: best - 0.1,
    })
  })
  expect(await screen.findByText('Chance to improve 100%')).toBeTruthy()
  expect(database.discs.get(worn)).toMatchObject({ location: 'Anby', level: 3 })
})

it('shows only reachable discs, even if a link points to a copy below the minimum', async () => {
  const app = await testApp()
  const { database } = setupAnby({ allowRainbow: true })
  database.enableFormulaValidation(validation)
  const ref = { sheet: 'stat', name: 'pen', dim: 'final' } as const
  database.teams.setTargetHit('Anby', ref)
  const strong = addDisc(database, '2', { location: 'Anby' })
  const minimum = (await calculateAgent(database, 'Anby'))!.value!
  database.discs.set(strong, { location: '' })
  const weak = addDisc(database, '1', {
    substats: [
      { key: 'crit_', upgrades: 1 },
      { key: 'crit_dmg_', upgrades: 1 },
      { key: 'atk', upgrades: 1 },
      { key: 'def', upgrades: 1 },
    ],
  })
  const setup = hitGoalSetup(database, 'Anby', ref)
  database.optimizationGoals.put({ ...setup, minimum })
  render(app(database, <PagePlan />, `/plan?goal=Anby&gear=disc&copy=${weak}`))
  expect(await screen.findByText('1 of 2 can reach the goal')).toBeTruthy()
  const list = screen.getByRole('list', { name: 'Unfinished discs' })
  expect(list.children).toHaveLength(1)
  expect(list.textContent).toContain('Slot 2')
  expect(list.textContent).not.toContain('Slot 1')
  act(() => {
    database.optimizationGoals.put({ ...setup, minimum: 1e9 })
  })
  expect(
    await screen.findByText('No tested disc can reach this goal.')
  ).toBeTruthy()
  expect(screen.queryByRole('list', { name: 'Unfinished discs' })).toBeNull()
})
