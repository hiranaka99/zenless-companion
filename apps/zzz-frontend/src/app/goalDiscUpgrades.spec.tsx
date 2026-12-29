import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { hitGoalSetup } from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import { calculateAgent } from '@zenless-companion/zzz/formula-ui'
import PagePlan from '@zenless-companion/zzz/page-plan'
import { expect, it } from 'vitest'
import { addDisc } from './gearTestUtils'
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
  // More than one page of identical candidates. Only the ID distinguishes them.
  const copies = Array.from({ length: 21 }, () => addDisc(database, '2'))
  const id = copies.at(-1)!
  database.optimizationGoals.put({
    ...hitGoalSetup(
      database,
      'Anby',
      database.teams.get('Anby')!.frames[0].ref
    ),
    minimum: 1e9,
  })
  render(
    app(
      database,
      <PagePlan />,
      `/plan?goal=Anby&gear=disc&copy=${id}&planned=1&step=basic`
    )
  )
  const results = await screen.findByRole('list', { name: 'Unfinished discs' })
  expect(results.firstElementChild?.textContent).toContain(`Copy ${id} ·`)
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
  render(app(database, <PagePlan />, '/plan'))
  fireEvent.click(
    await screen.findByRole('button', { name: 'Check unfinished discs' })
  )
  expect(await screen.findByText('1 disc checked.')).toBeTruthy()
  expect(screen.getByText('Goal chance 100%')).toBeTruthy()
  expect(screen.getByText(/Finished value/)).toBeTruthy()
  expect(screen.queryByText('Reached')).toBeNull()
  act(() => {
    database.discs.set(id, { level: 15, substats: substats(3) })
  })
  expect(await screen.findByText('Reached')).toBeTruthy()
  expect(screen.queryByText(/Finished value/)).toBeNull()
  expect(await screen.findByText(/No unfinished discs/)).toBeTruthy()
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
    minimum: 1e9,
  })
  const before = structuredClone(database.discs.values)
  render(app(database, <PagePlan />, '/plan'))
  fireEvent.click(
    await screen.findByRole('button', { name: 'Check unfinished discs' })
  )
  expect(await screen.findByText('3 discs checked.')).toBeTruthy()
  const list = within(screen.getByRole('list', { name: 'Unfinished discs' }))
  expect(list.getByText('Worn by Billy', { exact: false })).toBeTruthy()
  expect(list.queryByText('Worn by Nicole', { exact: false })).toBeNull()
  expect(list.getByText(`Copy ${spare} · Unequipped`)).toBeTruthy()
  expect(list.getByText(`Replaces ${worn}`, { exact: false })).toBeTruthy()
  expect(list.getByText(/odds for that are unknown/)).toBeTruthy()
  expect(list.getAllByText('Goal chance 0%')).toHaveLength(2)
  expect(database.discs.values).toEqual(before)
  act(() => {
    database.charMeta.set('Billy', { keepGear: true })
    database.discs.set(worn, {
      level: 3,
      substats: [...substats, { key: 'anomProf', upgrades: 1 }],
    })
  })
  expect(await screen.findByText('2 discs checked.')).toBeTruthy()
  const refreshed = within(
    screen.getByRole('list', { name: 'Unfinished discs' })
  )
  expect(refreshed.queryByText(/odds for that are unknown/)).toBeNull()
  expect(refreshed.queryByText(/Worn by Billy/)).toBeNull()
  expect(refreshed.getAllByText('Goal chance 0%')).toHaveLength(2)
  expect(refreshed.getAllByText(/Chance to improve/)).toHaveLength(2)
  expect(database.discs.get(worn)).toMatchObject({ location: 'Anby', level: 3 })
})
