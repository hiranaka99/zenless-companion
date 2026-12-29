import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { hitGoalSetup, initialWengine } from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import { calculateAgent } from '@zenless-companion/zzz/formula-ui'
import PagePlan from '@zenless-companion/zzz/page-plan'
import { afterEach, expect, it, vi } from 'vitest'
import { SolverWorker } from '../../../../tools/testing/SolverWorker'
import { addSearchDiscs } from './gearTestUtils'
import { measurePenDisc } from './goalTestUtils'
import { setupAnby, testApp } from './optimizeTestUtils'

afterEach(() => vi.unstubAllGlobals())

it('distinguishes a linked alternative from the lowest roll cap found across slots', async () => {
  const app = await testApp()
  vi.stubGlobal('Worker', SolverWorker)
  const { database: db } = setupAnby({
    slot4: ['atk_'],
    setFilter4: ['AstralVoice'],
    setFilter2: ['BloodwingNocturne'],
  })
  db.enableFormulaValidation(validation)
  const ref = { sheet: 'stat', name: 'pen', dim: 'final' } as const
  db.teams.setTargetHit('Anby', ref)
  db.wengines.new({
    ...initialWengine('DemaraBatteryMarkII'),
    location: 'Anby',
  })
  const ids = addSearchDiscs(db)
  db.discs.remove(ids[4])
  const { minimum, original } = await measurePenDisc(db)
  db.discs.new({ ...original, location: '' })
  // Replacing slot 4 costs all three existing PEN rolls. Other slots keep them.
  db.optimizationGoals.put({
    ...hitGoalSetup(db, 'Anby', ref),
    minimum: minimum * 2,
  })
  render(app(db, <PagePlan />, '/plan?goal=Anby&gear=replacement&slot=4'))
  const profile = await screen.findByRole(
    'region',
    { name: 'Example disc for slot 4' },
    { timeout: 5000 }
  )
  expect(within(profile).getByText(/PEN × 6/)).toBeTruthy()
  expect(
    screen.getByText(/lowest successful cap across the tested slots was 3/)
  ).toBeTruthy()
})

it('shows a read-only example in Plan and withdraws it when an unequipped copy meets the minimum', async () => {
  const app = await testApp()
  vi.stubGlobal('Worker', SolverWorker)
  const { database: db } = setupAnby({
    slot4: ['atk_'],
    setFilter4: ['AstralVoice'],
    setFilter2: ['BloodwingNocturne'],
  })
  db.enableFormulaValidation(validation)
  const ref = { sheet: 'stat', name: 'pen', dim: 'final' } as const
  db.teams.setTargetHit('Anby', ref)
  const engine = db.wengines.new({
    ...initialWengine('DemaraBatteryMarkII'),
    location: 'Anby',
  })
  const ids = addSearchDiscs(db, {
    1: 'Anby',
    2: 'Anby',
    3: 'Anby',
    4: 'Anby',
    6: 'Anby',
  })
  const { minimum, original } = await measurePenDisc(db)
  db.discs.set(ids[4], { location: 'Anby' })
  db.optimizationGoals.put({ ...hitGoalSetup(db, 'Anby', ref), minimum })
  const before = structuredClone(db.discs.values)
  render(app(db, <PagePlan />, '/plan'))
  fireEvent.click(
    await screen.findByRole('button', { name: 'Check replacement discs' })
  )
  const example = within(
    await screen.findByRole(
      'region',
      { name: 'Example disc for slot 4' },
      { timeout: 5000 }
    )
  )
  expect(example.getByText(/Astral Voice.*ATK%/)).toBeTruthy()
  expect(example.getByText(/PEN × 3/)).toBeTruthy()
  expect(example.getByText(/Meets the minimum/)).toBeTruthy()
  expect(example.getByText(new RegExp(ids[4]))).toBeTruthy()
  expect(example.getByText(new RegExp(ids[5]))).toBeTruthy()
  expect(example.getByText(new RegExp(engine))).toBeTruthy()
  expect(example.queryByRole('button', { name: /equip|save/i })).toBeNull()
  expect(db.discs.values).toEqual(before)
  act(() => {
    db.discs.new({ ...original, location: '' })
  })
  expect(
    screen.queryByRole('region', { name: 'Example disc for slot 4' })
  ).toBeNull()
  expect(await screen.findByText(/An owned build already meets/)).toBeTruthy()
})

it('withdraws a linked replacement as soon as a new upgrade plan closes the gap', async () => {
  const app = await testApp()
  vi.stubGlobal('Worker', SolverWorker)
  const { database: db } = setupAnby({
    slot4: ['atk_'],
    setFilter4: ['AstralVoice'],
    setFilter2: ['BloodwingNocturne'],
  })
  db.enableFormulaValidation(validation)
  const ref = { sheet: 'stat', name: 'atk', dim: 'final' } as const
  db.teams.setTargetHit('Anby', ref)
  db.wengines.new({
    ...initialWengine('DemaraBatteryMarkII'),
    location: 'Anby',
  })
  const ids = addSearchDiscs(db, {
    1: 'Anby',
    2: 'Anby',
    3: 'Anby',
    5: 'Anby',
    6: 'Anby',
  })
  db.discs.remove(ids[4])
  const minimum = (await calculateAgent(db, 'Anby'))!.value!
  const plan = { ...db.chars.get('Anby')!, agent: 'Anby' as const }
  db.chars.set('Anby', { level: 20, promotion: 1, core: 0 })
  db.optimizationGoals.put({ ...hitGoalSetup(db, 'Anby', ref), minimum })
  render(app(db, <PagePlan />, '/plan?goal=Anby&gear=replacement'))
  const example = { name: 'Example disc for slot 4' }
  await screen.findByRole('region', example, { timeout: 5000 })
  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: 'Hide replacement discs' })
  )
  act(() => {
    db.plans.put(plan)
  })
  expect(screen.queryByRole('region', example)).toBeNull()
  expect(
    await screen.findByText(/Planned upgrades and owned gear meet/)
  ).toBeTruthy()
  expect(screen.queryByText('Reached')).toBeNull()
  expect(db.chars.get('Anby')?.level).toBe(20)
})
