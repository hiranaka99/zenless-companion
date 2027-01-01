import { act, fireEvent, render, screen, within } from '@testing-library/react'
import {
  goalSetup,
  hitGoalSetup,
  initialWengine,
} from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import { calculateAgent } from '@zenless-companion/zzz/formula-ui'
import PagePlan from '@zenless-companion/zzz/page-plan'
import { expect, it } from 'vitest'
import { addDisc } from './gearTestUtils'
import {
  setupAnby,
  targetTurboVolt,
  testApp,
  untrained,
} from './optimizeTestUtils'

function setup() {
  const { database } = setupAnby({})
  database.enableFormulaValidation(validation)
  targetTurboVolt(database)
  addDisc(database, '2', { location: 'Anby', level: 15 })
  return database
}

const row = async () =>
  within(
    await screen.findByRole('region', {
      name: 'Optimization goal for Anby',
    })
  )

it('projects the support’s planned levels in the teammate’s saved stat and unit', async () => {
  const app = await testApp()
  function squad() {
    const db = setup()
    // Same support setup as agentCalculator.test.tsx, another squad member’s setup.
    db.chars.getOrCreate('Ellen')
    db.chars.getOrCreate('Soukaku')
    db.chars.set('Soukaku', untrained)
    db.teams.getOrCreate('Ellen')
    db.teams.setTeammate('Ellen', 'Soukaku', 0)
    db.teams.setConditional(
      'Ellen',
      'Soukaku',
      'flyTheFlag',
      'Soukaku',
      null,
      1
    )
    db.teams.setTargetHit('Ellen', { sheet: 'stat', name: 'atk', dim: 'final' })
    return db
  }
  const db = squad()
  db.chars.set('Soukaku', { level: 20, core: 0, promotion: 1 })
  const reference = squad()
  const minimum = (await calculateAgent(reference, 'Ellen'))!.value!
  expect((await calculateAgent(db, 'Ellen'))!.value).toBeLessThan(minimum)
  db.optimizationGoals.put({ ...goalSetup(db, 'Soukaku', 'Ellen'), minimum })
  db.plans.put({ ...reference.chars.get('Soukaku')!, agent: 'Soukaku' })
  db.teams.setTargetHits('Ellen', [])
  render(app(db, <PagePlan />, '/plan?goal=Soukaku'))
  const expected = new Intl.NumberFormat('en', {
    maximumFractionDigits: 2,
  }).format(minimum)
  expect(
    await screen.findByText(`Projected ${expected} Final ATK`)
  ).toBeTruthy()
  expect(screen.getByText('The plan would meet your goal.')).toBeTruthy()
  expect(screen.queryByText('Reached')).toBeNull()
})

it('matches a separately upgraded build at the exact minimum without applying any upgrades', async () => {
  const app = await testApp()
  const db = setup()
  const reference = setup()
  const levels = { level: 60, promotion: 5, basic: 10, core: 6 } as const
  const engine = {
    ...initialWengine('SteamOven'),
    location: 'Anby',
    level: 60,
    modification: 5,
  } as const
  reference.chars.set('Anby', levels)
  reference.wengines.new(engine)
  const minimum = (await calculateAgent(reference, 'Anby'))!.value!
  db.chars.set('Anby', { level: 50, promotion: 4, basic: 9, core: 4 })
  db.wengines.new({ ...engine, level: 50, modification: 4 })
  const before = (await calculateAgent(db, 'Anby'))!
  db.optimizationGoals.put({
    ...hitGoalSetup(db, 'Anby', before.target.ref),
    minimum,
  })
  db.plans.put({
    ...db.chars.get('Anby')!,
    agent: 'Anby',
    ...levels,
    wengine: engine,
  })
  db.teams.set('Anby', { enemyDef: 50000 })
  const original = structuredClone([
    db.chars.values,
    db.wengines.values,
    db.accountData.get(),
  ])
  render(app(db, <PagePlan />, '/plan?goal=Anby'))
  const goal = await row()
  const format = new Intl.NumberFormat('en', { maximumFractionDigits: 2 })
    .format
  expect(await goal.findByText(`Projected ${format(minimum)} DMG`)).toBeTruthy()
  expect(goal.getByText(`Equipped ${format(before.value!)} DMG`)).toBeTruthy()
  expect(goal.getByText('The plan would meet your goal.')).toBeTruthy()
  expect(goal.queryByText('Reached')).toBeNull()
  const [saved] = db.optimizationGoals.get().goals
  expect(saved.history?.entries.map(({ value }) => value)).toEqual([
    before.value,
  ])
  expect([db.chars.values, db.wengines.values, db.accountData.get()]).toEqual(
    original
  )
})

it('allocates materials in plan order and jumps to an affordable skill even while Core Skill needs weekly drops', async () => {
  const app = await testApp()
  const db = setup()
  db.chars.set('Anby', { core: 5 })
  const before = (await calculateAgent(db, 'Anby'))!
  db.optimizationGoals.put({
    ...hitGoalSetup(db, 'Anby', before.target.ref),
    minimum: before.value! * 2,
  })
  const levels = { ...db.chars.get('Anby')!, basic: 2 }
  db.plans.put({ ...levels, agent: 'Soldier0Anby', core: 0 })
  db.plans.put({ ...levels, agent: 'Anby', core: 6 })
  render(app(db, <PagePlan />, '/plan?goal=Anby'))
  const goal = await row()
  expect(await goal.findByText('Inventory unknown')).toBeTruthy()
  // Basic Shock Chips for one first skill upgrade, as in costs.test.ts
  // (HakushinData c89ce79, character/1011.json).
  act(() => {
    db.accountData.set({
      items: [
        { id: 10, count: 10_000_000 },
        { id: 100113, count: 2 },
      ],
    })
  })
  expect(goal.getByText(/Battery Charge/)).toBeTruthy()
  expect(goal.getByText(/Notorious Hunt.*4 fights/)).toBeTruthy()
  expect(goal.queryByText('Ready now')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Move Anby' }))
  fireEvent.click(screen.getByRole('menuitem', { name: 'Move Anby up' }))
  expect(goal.getByText('Ready now')).toBeTruthy()
  fireEvent.click(goal.getByRole('button', { name: /Basic Attack/ }))
  expect(document.activeElement).toBe(
    screen.getByRole('combobox', { name: 'Basic Attack' })
  )
})

it('identifies the assumed swap, withholding the projection when the copy is missing or protected', async () => {
  const app = await testApp()
  const db = setup()
  db.chars.getOrCreate('Billy')
  const before = (await calculateAgent(db, 'Anby'))!
  const saved = hitGoalSetup(db, 'Anby', before.target.ref)
  db.optimizationGoals.put({
    ...saved,
    minimum: before.value! + 1,
    filters: { ...saved.filters, optWengine: true, useEquippedWengine: true },
  })
  db.plans.put({
    ...db.chars.get('Anby')!,
    agent: 'Anby',
    wengine: initialWengine('SteamOven'),
  })
  render(app(db, <PagePlan />, '/plan?goal=Anby'))
  const goal = await row()
  expect(
    await goal.findByText('No copy of Steam Oven is available for this plan.')
  ).toBeTruthy()
  expect(goal.queryByText(/Projected/)).toBeNull()
  expect(db.wengines.size).toBe(0)
  let id = ''
  act(() => {
    id = db.wengines.new({ ...initialWengine('SteamOven'), location: 'Billy' })
  })
  expect(await goal.findByText(/Borrow Steam Oven from Billy/)).toBeTruthy()
  expect(goal.getByText(/Phase 1/).textContent).toContain(id)
  expect(goal.getByText('The plan would meet your goal.')).toBeTruthy()
  expect(db.wengines.get(id)?.location).toBe('Billy')
  act(() => {
    db.charMeta.set('Billy', { keepGear: true })
  })
  expect(await goal.findByText('Billy’s gear is protected.')).toBeTruthy()
  expect(goal.queryByText(/Projected/)).toBeNull()
  expect(goal.queryByText('The plan would meet your goal.')).toBeNull()
  expect(db.wengines.get(id)?.location).toBe('Billy')
})

it('distinguishes a blocked projection from a gap smaller than the displayed precision', async () => {
  const app = await testApp()
  const db = setup()
  const reference = setup()
  reference.chars.set('Anby', { basic: 2 })
  const { target, value } = (await calculateAgent(reference, 'Anby'))!
  const saved = hitGoalSetup(db, 'Anby', target.ref)
  db.plans.put({ ...db.chars.get('Anby')!, agent: 'Anby', basic: 2 })
  db.optimizationGoals.put({
    ...saved,
    minimum: value!,
    filters: {
      ...saved.filters,
      statFilters: [
        {
          tag: { q: 'atk', qt: 'final' },
          value: 1000000,
          isMax: false,
          disabled: false,
        },
      ],
    },
  })
  render(app(db, <PagePlan />, '/plan?goal=Anby'))
  const goal = await row()
  await goal.findByText(/Projected/)
  expect(goal.queryByText('The plan would meet your goal.')).toBeNull()
  const limits = goal.getByText(/Outside the saved stat limits/)
  expect(limits.textContent).toMatch(/Outside the saved stat limits.*ATK/)
  expect(within(limits).getByTestId('AtkIcon')).toBeTruthy()
  act(() => {
    db.optimizationGoals.put({ ...saved, minimum: value! + 0.0001 })
  })
  expect(goal.getByText('Less than 0.01 DMG to go after upgrades')).toBeTruthy()
  expect(goal.queryByText('The plan would meet your goal.')).toBeNull()
})

it('separates the W-Engine swap from leveling it, then retires the projection after the actual upgrades', async () => {
  const app = await testApp()
  const db = setup()
  const reference = setup()
  const engine = {
    ...initialWengine('SteamOven'),
    level: 50,
    modification: 4,
  } as const
  const id = db.wengines.new(engine)
  reference.wengines.new({ ...engine, location: 'Anby' })
  const swapped = (await calculateAgent(reference, 'Anby'))!
  const saved = hitGoalSetup(db, 'Anby', swapped.target.ref)
  db.optimizationGoals.put({
    ...saved,
    minimum: swapped.value! + 1,
    filters: { ...saved.filters, optWengine: true, wlevelLow: 50 },
  })
  db.plans.put({
    ...db.chars.get('Anby')!,
    agent: 'Anby',
    wengine: initialWengine('SteamOven'),
  })
  render(app(db, <PagePlan />, '/plan?goal=Anby'))
  const goal = await row()
  await goal.findByText(/Projected/)
  const format = new Intl.NumberFormat('en', { maximumFractionDigits: 2 })
    .format
  expect(goal.getByText('Equip Steam Oven from inventory')).toBeTruthy()
  expect(
    goal.getByText(`Swap alone · ${format(swapped.value!)} DMG`)
  ).toBeTruthy()
  act(() => {
    db.wengines.set(id, { location: 'Anby' })
  })
  expect(goal.queryByText(/Swap alone/)).toBeNull()
  expect(goal.queryByText(/Steam Oven/)).toBeNull()
  expect(goal.getByText(/Projected/)).toBeTruthy()
  act(() => {
    db.wengines.set(id, { level: 60, modification: 5 })
  })
  expect(goal.getByText('Reached')).toBeTruthy()
  expect(goal.queryByText(/Projected/)).toBeNull()
})
