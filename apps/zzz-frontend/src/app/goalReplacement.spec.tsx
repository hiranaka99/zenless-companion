import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { hitGoalSetup, initialWengine } from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import { calculateAgent } from '@zenless-companion/zzz/formula-ui'
import PagePlan from '@zenless-companion/zzz/page-plan'
import { afterEach, expect, it, vi } from 'vitest'
import { SolverWorker } from '../../../../tools/testing/SolverWorker'
import { addDisc, addSearchDiscs } from './gearTestUtils'
import { setupAnby, testApp } from './optimizeTestUtils'

afterEach(() => vi.unstubAllGlobals())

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
  const copy = addDisc(db, '4', {
    setKey: 'AstralVoice',
    mainStatKey: 'atk_',
    level: 15,
    location: 'Anby',
    substats: [
      { key: 'pen', upgrades: 3 },
      { key: 'hp', upgrades: 2 },
      { key: 'def', upgrades: 2 },
      { key: 'atk', upgrades: 2 },
    ],
  })
  const minimum = (await calculateAgent(db, 'Anby'))!.value!
  const original = db.discs.get(copy)!
  db.discs.remove(copy)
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
