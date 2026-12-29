import { act, render, screen, within } from '@testing-library/react'
import { hitGoalSetup, initialWengine } from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import PagePlan from '@zenless-companion/zzz/page-plan'
import {
  type DiscStage,
  DiscStages,
} from '@zenless-companion/zzz/page-plan/today'
import { afterEach, expect, it, vi } from 'vitest'
import { SolverWorker } from '../../../../tools/testing/SolverWorker'
import { addSearchDiscs } from './gearTestUtils'
import { setupAnby, testApp } from './optimizeTestUtils'

afterEach(() => vi.unstubAllGlobals())

async function openReplacement(slot: 4 | 6 = 4, stages?: DiscStage[]) {
  const app = await testApp()
  vi.stubGlobal('Worker', SolverWorker)
  const { database: db } = setupAnby({
    [`slot${slot}`]: ['atk_'],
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
  db.discs.remove(ids[slot])
  db.optimizationGoals.put({ ...hitGoalSetup(db, 'Anby', ref), minimum: 1 })
  const plan = stages ? (
    <DiscStages.Provider value={stages}>
      <PagePlan />
    </DiscStages.Provider>
  ) : (
    <PagePlan />
  )
  render(app(db, plan, '/plan?goal=Anby&gear=replacement'))
  const example = within(
    await screen.findByRole(
      'region',
      { name: `Example disc for slot ${slot}` },
      { timeout: 5000 }
    )
  )
  return { db, example }
}

it('opens the full profile with a Routine Cleanup that drops the requested set', async () => {
  const { example } = await openReplacement()
  expect(
    example.getByRole('group', { name: 'Slot 4 · Empty slot' }).textContent
  ).toMatch(/Astral Voice.*ATK%/)
  expect(example.getByText(/PEN ×/)).toBeTruthy()
  expect(
    example.getByText(
      /Routine Cleanup.*Monster Duet.*can drop Astral Voice.*3\.4/
    )
  ).toBeTruthy()
  expect(example.queryByText(/Monster and Weirdo/)).toBeNull()
})

it('keeps the requirements when the requested set has no named destination', async () => {
  const { example } = await openReplacement(6)
  expect(
    example.getByRole('group', { name: 'Slot 6 · Empty slot' }).textContent
  ).toMatch(/Bloodwing Nocturne.*ATK%/)
  expect(example.getByText(/PEN ×/)).toBeTruthy()
  expect(
    example.getByText(/No verified farming location for Bloodwing Nocturne/)
  ).toBeTruthy()
  expect(example.queryByText(/Routine Cleanup/)).toBeNull()
})

it('withdraws a stale stage as soon as the account reports another game version', async () => {
  const { db, example } = await openReplacement()
  const report = (gameVersion: string) =>
    act(() => {
      db.accountData.receive({ version: 1, gameVersion })
    })
  report('3.4')
  expect(example.getByText(/Monster Duet/)).toBeTruthy()
  report('3.5')
  expect(example.queryByText(/Monster Duet/)).toBeNull()
  expect(
    example.getByText(/Astral Voice.*only verified for ZZZ 3\.4/)
  ).toBeTruthy()
  expect(
    example.getByRole('group', { name: 'Slot 4 · Empty slot' }).textContent
  ).toMatch(/Astral Voice.*ATK%/)
})

// Synthetic drop tables exercise combinations absent from the bundled data.
it('lists every distinct destination for the set and skips unrelated stages', async () => {
  const { example } = await openReplacement(4, [
    { id: '12251001', sets: ['AstralVoice', 'SwingJazz'] },
    { id: '12251002', sets: ['FangedMetal'] },
    { id: '12251008', sets: ['BranchBladeSong', 'AstralVoice'] },
  ])
  expect(
    example.getByText(/Monster and Weirdo can drop Astral Voice/)
  ).toBeTruthy()
  expect(example.getByText(/Monster Duet can drop Astral Voice/)).toBeTruthy()
  expect(example.queryByText(/Fist and Gun/)).toBeNull()
})

it('flags conflicting drop tables and only lists undisputed destinations once', async () => {
  const { example } = await openReplacement(4, [
    { id: '12251001', sets: ['AstralVoice', 'SwingJazz'] },
    { id: '12251001', sets: ['SwingJazz', 'ChaoticMetal'] },
    { id: '12251008', sets: ['AstralVoice', 'BranchBladeSong'] },
    { id: '12251008', sets: ['BranchBladeSong', 'AstralVoice'] },
  ])
  expect(
    example.getByText(/conflicting drop data for Astral Voice/i)
  ).toBeTruthy()
  expect(example.queryByText(/Monster and Weirdo/)).toBeNull()
  expect(example.getByText(/Monster Duet can drop Astral Voice/)).toBeTruthy()
  expect(
    example.getByRole('group', { name: 'Slot 4 · Empty slot' }).textContent
  ).toMatch(/Astral Voice.*ATK%/)
})
