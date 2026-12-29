import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import {
  getTeamTarget,
  goalSetup,
  hitGoalSetup,
  initialWengine,
  type ZzzDatabase,
} from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import { calculateAgent } from '@zenless-companion/zzz/formula-ui'
import PageHome from '@zenless-companion/zzz/page-home'
import PagePlan from '@zenless-companion/zzz/page-plan'
import { afterEach, expect, it, vi } from 'vitest'
import { SolverWorker } from '../../../../tools/testing/SolverWorker'
import { addSearchDiscs } from './gearTestUtils'
import { setupAnby, targetTurboVolt, testApp } from './optimizeTestUtils'

afterEach(() => vi.unstubAllGlobals())

function setup() {
  vi.stubGlobal('Worker', SolverWorker)
  const { database: db, configId } = setupAnby({})
  db.enableFormulaValidation(validation)
  targetTurboVolt(db)
  db.chars.getOrCreate('Ellen')
  db.teams.getOrCreate('Ellen')
  db.teams.setTeammateOptConfigId('Ellen', 'Ellen', configId)
  db.teams.setTargetHit('Ellen', {
    sheet: 'Ellen',
    name: 'BasicAttackFlashFreezeTrimming_2',
    dim: 'standardDmg',
  })
  const engine = db.wengines.new(initialWengine('DemaraBatteryMarkII'))
  const first = addSearchDiscs(db, {
    1: 'Anby',
    3: 'Anby',
    4: 'Anby',
    5: 'Anby',
    6: 'Anby',
  })
  const second = addSearchDiscs(db, {
    1: 'Ellen',
    2: 'Billy',
    3: 'Ellen',
    4: 'Ellen',
    5: 'Ellen',
    6: 'Ellen',
  })
  for (const agent of ['Anby', 'Ellen'] as const) {
    const saved = hitGoalSetup(
      db,
      agent,
      getTeamTarget(db.teams.get(agent)!).hits[0].ref
    )
    db.optimizationGoals.put({
      ...saved,
      minimum: 1e6,
      filters: {
        ...saved.filters,
        optWengine: true,
        wEngineTypes: ['stun'],
        useEquipped: false,
        useEquippedWengine: false,
        allowRainbow: true,
      },
    })
  }
  return { db, engine, disc: first[2], other: second[2] }
}

async function showBuilds(db: ZzzDatabase) {
  const app = await testApp()
  render(app(db, <PagePlan />, '/plan'))
  await screen.findByRole('region', { name: 'Gear across goals' })
}

it('reserves the only usable gear for the first goal on Account and follows priority changes', async () => {
  const app = await testApp()
  const { db, disc, engine } = setup()
  for (const goal of db.optimizationGoals.get().goals) {
    db.discs.set(disc, { location: goal.agent })
    db.wengines.set(engine, { location: goal.agent })
    const minimum = (await calculateAgent(db, goal.agent))!.value!
    db.optimizationGoals.put({ ...goal, minimum })
    db.discs.set(disc, { location: '' })
    db.wengines.set(engine, { location: '' })
  }
  render(app(db, <PageHome />))
  const check = async (first: string, second: string) => {
    await screen.findByRole(
      'link',
      { name: `Review shared gear for ${second}` },
      { timeout: 5000 }
    )
    expect(
      screen.getByRole('link', { name: `Ready to equip for ${first}` })
        .textContent
    ).toBe('Ready to equip')
  }
  await check('Anby', 'Ellen')
  act(() => {
    db.optimizationGoals.move('Ellen', 0)
  })
  await check('Ellen', 'Anby')
})

it('says nothing about gear across goals while every goal can have its best build', async () => {
  const app = await testApp()
  const { db, disc, other, engine } = setup()
  const spare = db.wengines.new(initialWengine('DemaraBatteryMarkII'))
  db.wengines.set(engine, { location: 'Anby' })
  db.wengines.set(spare, { location: 'Ellen' })
  db.discs.set(disc, { location: 'Anby' })
  db.discs.set(other, { location: 'Ellen' })
  render(app(db, <PagePlan />, '/plan'))
  for (const agent of ['Anby', 'Ellen'])
    fireEvent.click(
      await screen.findByRole('button', {
        name: `Optimization goal for ${agent}`,
      })
    )
  await waitFor(
    () =>
      expect(screen.getAllByText('Best owned build equipped')).toHaveLength(2),
    { timeout: 5000 }
  )
  expect(screen.queryByRole('region', { name: 'Gear across goals' })).toBeNull()
  act(() => {
    db.wengines.set(spare, { location: '' })
    db.wengines.set(engine, { location: '' })
    db.wengines.remove(spare)
  })
  expect(
    await screen.findByRole('region', { name: 'Gear across goals' })
  ).toBeTruthy()
})

it('names both shared copies and explains the limits of the comparison', async () => {
  const { db, engine, disc } = setup()
  await showBuilds(db)
  const comparison = within(
    screen.getByRole('region', { name: 'Gear across goals' })
  )
  expect(
    comparison.getByText(/Astral Voice.*2.*Anby.*Ellen/).textContent
  ).not.toContain(disc)
  expect(
    comparison.getByText(/Demara Battery Mark II.*Anby.*Ellen/).textContent
  ).toContain(engine)
  expect(
    comparison.getByText(/No compatible combination among these builds/)
  ).toBeTruthy()
})

const selection = (agent: string) =>
  within(screen.getByRole('group', { name: `Combined build for ${agent}` }))

it('keeps a constrained second choice possible and identifies the owner of the substitute', async () => {
  const { db, other, disc } = setup()
  db.wengines.new(initialWengine('DemaraBatteryMarkII'))
  const [anby, ellen] = db.optimizationGoals.get().goals
  db.teams.setTeammate('Anby', 'Ellen', 0)
  db.optimizationGoals.put({
    ...anby,
    ...goalSetup(db, 'Anby'),
    filters: { ...anby.filters, useEquipped: true },
  })
  db.optimizationGoals.put({
    ...ellen,
    filters: { ...ellen.filters, maxBuildsToShow: 1 },
  })
  await showBuilds(db)
  const first = selection('Anby')
  fireEvent.click(first.getByText('Review pieces'))
  expect(first.getByText(/Astral Voice.*slot 2/).textContent).not.toContain(
    other
  )
  expect(first.getByText('Worn by Billy')).toBeTruthy()
  const second = selection('Ellen')
  fireEvent.click(second.getByText('Review pieces'))
  expect(second.getByText(/Astral Voice.*slot 2/).textContent).not.toContain(
    disc
  )
  act(() => {
    db.charMeta.set('Billy', { keepGear: true })
  })
  expect(screen.queryByText('Review pieces')).toBeNull()
  expect(
    await screen.findByText(/No compatible combination among these builds/)
  ).toBeTruthy()
})

it('assigns the stronger disc by priority, accepts identical separate engines and withdraws obsolete advice', async () => {
  const { db, disc, other, engine } = setup()
  const spare = db.wengines.new(initialWengine('DemaraBatteryMarkII'))
  db.discs.set(other, {
    location: '',
    substats: [
      { key: 'hp_', upgrades: 2 },
      { key: 'def_', upgrades: 2 },
      { key: 'def', upgrades: 2 },
      { key: 'hp', upgrades: 2 },
    ],
  })
  await showBuilds(db)
  const check = (higher: string, lower: string) => {
    const first = selection(higher)
    const second = selection(lower)
    expect(first.getByText('Same score as individual best')).toBeTruthy()
    expect(second.getByText(/DMG below individual best/)).toBeTruthy()
    expect(second.getByText(/Combined .* DMG/)).toBeTruthy()
    expect(second.getByText(/DMG short of the goal/)).toBeTruthy()
    fireEvent.click(first.getByText('Review pieces'))
    fireEvent.click(second.getByText('Review pieces'))
    expect(first.getByText(/Astral Voice.*slot 2/).textContent).toContain(
      'CRIT Rate'
    )
    expect(second.getByText(/Astral Voice.*slot 2/).textContent).toContain('HP')
    const [a, b] = first.queryByText(engine) ? [engine, spare] : [spare, engine]
    expect(first.getByText(a)).toBeTruthy()
    expect(second.getByText(b)).toBeTruthy()
  }
  check('Anby', 'Ellen')
  fireEvent.click(screen.getByRole('button', { name: 'Move Anby’s goal down' }))
  check('Ellen', 'Anby')
  expect(db.discs.get(disc)?.location).toBe('')
  expect(db.wengines.get(engine)?.location).toBe('')
  act(() => {
    db.discs.set(other, { location: 'Billy' })
  })
  expect(screen.queryByText('Review pieces')).toBeNull()
  expect(
    await screen.findByText(/No compatible combination among these builds/)
  ).toBeTruthy()
})

it('recalculates a teammate target with both builds and drops the comparison on archive', async () => {
  const { db, disc, other, engine } = setup()
  db.teams.setTeammate('Ellen', 'Anby', 0)
  db.discs.set(other, { location: '' })
  const spare = db.wengines.new(initialWengine('DemaraBatteryMarkII'))
  for (const goal of db.optimizationGoals.get().goals) {
    db.optimizationGoals.put({
      ...goal,
      ...goalSetup(db, goal.agent, 'Ellen'),
      filters: goal.filters,
    })
  }
  // Both slots have interchangeable copies. Calculate the actual result for
  // the same two builds, then put the pieces back before opening Plan.
  db.wengines.set(engine, { location: 'Anby' })
  db.wengines.set(spare, { location: 'Ellen' })
  db.discs.set(disc, { location: 'Anby' })
  db.discs.set(other, { location: 'Ellen' })
  const score = (await calculateAgent(db, 'Ellen'))!.value!
  const expected =
    'Combined ' +
    score.toLocaleString('en', { maximumFractionDigits: 2 }) +
    ' DMG'
  db.wengines.set(engine, { location: '' })
  db.wengines.set(spare, { location: '' })
  db.discs.set(disc, { location: '' })
  db.discs.set(other, { location: '' })
  await showBuilds(db)
  expect(selection('Anby').getByText('Ellen’s target')).toBeTruthy()
  expect(selection('Anby').getByText(expected)).toBeTruthy()
  expect(selection('Anby').getByText(/DMG above individual best/)).toBeTruthy()
  expect(selection('Ellen').getByText(expected)).toBeTruthy()
  const ellen = within(
    screen.getByRole('region', { name: 'Optimization goal for Ellen' })
  )
  fireEvent.click(
    ellen.getByRole('button', { name: 'Optimization goal for Ellen' })
  )
  fireEvent.click(ellen.getByRole('button', { name: 'Archive goal' }))
  expect(screen.queryByRole('region', { name: 'Gear across goals' })).toBeNull()
})

it('explains why changing a teammate’s engine invalidates an otherwise disjoint pair', async () => {
  const { db, other } = setup()
  db.teams.setTeammate('Ellen', 'Anby', 0)
  db.discs.set(other, { location: '' })
  db.wengines.new(initialWengine('DemaraBatteryMarkII'))
  db.wengines.new({ ...initialWengine('CannonRotor'), location: 'Ellen' })
  db.teams.setTargetHit('Ellen', {
    sheet: 'CannonRotor',
    name: 'damage',
    dim: 'standardDmg',
  })
  const anby = db.optimizationGoals.get().goals[0]
  db.optimizationGoals.put({
    ...anby,
    ...goalSetup(db, 'Anby', 'Ellen'),
    filters: anby.filters,
  })
  await showBuilds(db)
  const panel = within(
    screen.getByRole('region', { name: 'Gear across goals' })
  )
  expect(panel.queryByText('Review pieces')).toBeNull()
  expect(
    panel.getByText(
      'A gear change makes the saved target for Anby unavailable.'
    )
  ).toBeTruthy()
})

it('keeps an independent third goal ready when the first two need the same engine', async () => {
  const app = await testApp()
  const { db } = setup()
  db.chars.getOrCreate('Billy')
  db.teams.getOrCreate('Billy')
  const ref = { sheet: 'stat', name: 'hp', dim: 'final' } as const
  db.teams.setTargetHit('Billy', ref)
  db.wengines.new({ ...initialWengine('CannonRotor'), location: 'Billy' })
  const ids = addSearchDiscs(db, {
    1: 'Billy',
    2: 'Billy',
    3: 'Billy',
    4: 'Billy',
    5: 'Billy',
    6: 'Billy',
  })
  for (const id of Object.values(ids)) db.discs.set(id, { level: 14 })
  const minimum = (await calculateAgent(db, 'Billy'))!.value!
  db.discs.set(ids[1], { location: '' })
  const saved = hitGoalSetup(db, 'Billy', ref)
  db.optimizationGoals.put({
    ...saved,
    minimum,
    filters: {
      ...db.optimizationGoals.get().goals[0].filters,
      levelLow: 14,
      levelHigh: 14,
      optWengine: false,
    },
  })
  render(app(db, <PageHome />))
  await screen.findByRole(
    'link',
    { name: /Review shared gear for Ellen/ },
    { timeout: 5000 }
  )
  expect(
    await within(
      screen.getByRole('region', { name: 'Optimization goal for Billy' })
    ).findByRole(
      'link',
      { name: /Ready to equip for Billy/ },
      { timeout: 5000 }
    )
  ).toBeTruthy()
})

it('warns when different unfinished discs need the same companion engine and follows priority', async () => {
  const app = await testApp()
  const { db, engine, disc, other } = setup()
  const ref = { sheet: 'stat', name: 'atk', dim: 'final' } as const
  for (const goal of db.optimizationGoals.get().goals) {
    const { agent, filters } = goal
    const id = agent === 'Anby' ? disc : other
    db.discs.set(id, { location: agent })
    db.teams.setTargetHit(agent, ref)
    db.wengines.set(engine, { location: agent })
    const minimum = (await calculateAgent(db, agent))!.value!
    db.wengines.set(engine, { location: '' })
    db.discs.set(id, { level: 12 })
    db.optimizationGoals.put({
      ...hitGoalSetup(db, agent, ref),
      filters,
      minimum,
    })
  }
  render(app(db, <PageHome />))
  const check = async (first: string, id: string) => {
    const warning = await within(
      screen.getByRole('region', {
        name: `Optimization goal for ${first === 'Anby' ? 'Ellen' : 'Anby'}`,
      })
    ).findByRole(
      'link',
      { name: new RegExp(`Already suggested for ${first}`) },
      { timeout: 5000 }
    )
    expect(warning.textContent).toContain(engine)
    const link = screen.getByRole('link', { name: /Level an owned disc/ })
    expect(link.getAttribute('href')).toContain(`copy=${id}`)
    expect(link.textContent).not.toContain(id)
  }
  await check('Anby', disc)
  act(() => {
    db.optimizationGoals.move('Ellen', 0)
  })
  await check('Ellen', other)
  expect(db.wengines.get(engine)?.location).toBe('')
})

it('does not withhold a ready owned build for another goal’s below-minimum comparison', async () => {
  const app = await testApp()
  const { db, disc, engine } = setup()
  db.discs.set(disc, { location: 'Ellen' })
  db.wengines.set(engine, { location: 'Ellen' })
  const minimum = (await calculateAgent(db, 'Ellen'))!.value!
  db.optimizationGoals.put({ ...db.optimizationGoals.get().goals[1], minimum })
  db.discs.set(disc, { location: '' })
  db.wengines.set(engine, { location: '' })
  render(app(db, <PageHome />))
  await screen.findByRole('link', { name: /View plan for Anby/ })
  expect(
    await screen.findByRole(
      'link',
      { name: /Ready to equip for Ellen/ },
      { timeout: 5000 }
    )
  ).toBeTruthy()
})
