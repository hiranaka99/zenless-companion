import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { hitGoalSetup, ZzzDatabase } from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import { calculateAgent } from '@zenless-companion/zzz/formula-ui'
import PageHome from '@zenless-companion/zzz/page-home'
import PagePlan from '@zenless-companion/zzz/page-plan'
import { expect, it, onTestFinished, vi } from 'vitest'
import { addDisc } from './gearTestUtils'
import { setupAnby, targetTurboVolt, testApp } from './optimizeTestUtils'

async function openHistory() {
  fireEvent.click(await screen.findByRole('button', { name: 'Score history' }))
  return within(await screen.findByRole('list', { name: 'Equipped history' }))
}

it('shows dated equipped values from Account in Plan, including a drop after reaching the goal', async () => {
  const app = await testApp()
  const { database } = setupAnby({})
  database.enableFormulaValidation(validation)
  targetTurboVolt(database)
  const disc = addDisc(database, '2', { location: 'Anby', level: 15 })
  const minimum = (await calculateAgent(database, 'Anby'))!.value!
  const ref = database.teams.get('Anby')!.frames[0].ref
  database.optimizationGoals.put({
    ...hitGoalSetup(database, 'Anby', ref),
    minimum,
  })
  vi.setSystemTime(new Date(2026, 9, 15, 11))
  onTestFinished(() => {
    vi.useRealTimers()
  })
  const account = render(app(database, <PageHome />))
  await screen.findByText('Reached')
  const high = screen
    .getByText(/^Equipped .* DMG$/)
    .textContent.replace(/^Equipped /, '')
  vi.setSystemTime(new Date(2026, 9, 16, 11))
  act(() => {
    database.discs.set(disc, { location: '' })
  })
  await waitFor(() => expect(screen.queryByText('Reached')).toBeNull())
  const low = screen
    .getByText(/^Equipped .* DMG$/)
    .textContent.replace(/^Equipped /, '')
  expect(low).not.toBe(high)
  account.unmount()
  const loaded = new ZzzDatabase(1, database.storage, validation)
  render(app(loaded, <PagePlan />, '/plan?goal=Anby'))
  const list = await openHistory()
  const rows = list.getAllByRole('listitem')
  expect(rows).toHaveLength(2)
  expect(rows[0].textContent).toContain('Oct 16, 2026')
  expect(rows[0].textContent).toContain(low)
  expect(rows[1].textContent).toContain('Oct 15, 2026')
  expect(rows[1].textContent).toContain(high)
})

it('separates changes of formula, minimum, fight and target and skips an unavailable squad', async () => {
  const app = await testApp()
  const { database } = setupAnby({})
  database.enableFormulaValidation(validation)
  targetTurboVolt(database)
  const ref = database.teams.get('Anby')!.frames[0].ref!
  const setup = hitGoalSetup(database, 'Anby', ref)
  const goals = database.optimizationGoals
  goals.put({ ...setup, minimum: 100 })
  goals.recordEquipped(goals.get().goals[0], {
    value: 120,
    unit: 'DMG',
    formulaVersion: 'older',
  })
  render(app(database, <PagePlan />, '/plan?goal=Anby'))
  const list = await openHistory()
  await screen.findByText(/^Equipped .* DMG$/)
  expect(list.getByText('Formula version changed')).toBeTruthy()
  act(() => {
    goals.put({ ...setup, minimum: 200 })
  })
  expect(list.getByText('Minimum 100 DMG → 200 DMG')).toBeTruthy()
  const missing = {
    ...setup.team,
    teammates: [...setup.team.teammates, { characterKey: 'Ellen' as const }],
  }
  act(() => {
    goals.put({ ...setup, team: missing, minimum: 200 })
  })
  await screen.findByText('Needs review')
  expect(list.getAllByRole('listitem')).toHaveLength(3)
  act(() => {
    database.chars.getOrCreate('Ellen')
  })
  await list.findByText('Fight changed')
  const other = hitGoalSetup(database, 'Anby', {
    ...ref,
    name: 'BasicAttackTurboVolt_1',
  })
  act(() => {
    goals.put({
      ...other,
      team: { ...missing, frames: other.team.frames },
      minimum: 200,
    })
  })
  await list.findByText('Target changed')
  expect(list.getAllByRole('listitem')).toHaveLength(5)
})

it('shows only the last 50 readings and distinguishes a drop hidden by display rounding', async () => {
  const app = await testApp()
  const { database } = setupAnby({})
  targetTurboVolt(database)
  const ref = database.teams.get('Anby')!.frames[0].ref
  const goals = database.optimizationGoals
  goals.put({ ...hitGoalSetup(database, 'Anby', ref), minimum: 100 })
  const record = (value: number) =>
    goals.recordEquipped(goals.get().goals[0], {
      value,
      unit: 'DMG',
      formulaVersion: 'older',
    })
  for (let i = 1; i <= 49; i++) record(i)
  record(100)
  record(99.999)
  render(app(database, <PagePlan />, '/plan?goal=Anby'))
  await screen.findByText(/^Equipped .* DMG$/)
  const list = await openHistory()
  const rows = list.getAllByRole('listitem')
  expect(rows).toHaveLength(50)
  expect(rows[1].textContent).not.toContain('Met minimum')
  expect(rows[2].textContent).toContain('Met minimum')
  expect(within(rows[49]).getByText('3 DMG')).toBeTruthy()
})
