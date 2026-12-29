import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { hitGoalSetup, initialWengine } from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import { calculateAgent } from '@zenless-companion/zzz/formula-ui'
import PagePlan from '@zenless-companion/zzz/page-plan'
import { afterEach, expect, it, vi } from 'vitest'
import { SolverWorker } from '../../../../tools/testing/SolverWorker'
import { addDisc, addSearchDiscs } from './gearTestUtils'
import { setupAnby, targetTurboVolt, testApp } from './optimizeTestUtils'

afterEach(() => {
  vi.unstubAllGlobals()
})

it('compares a broken set with the companion swap and withdraws the example if that copy disappears', async () => {
  vi.stubGlobal('Worker', SolverWorker)
  const app = await testApp()
  const { database } = setupAnby({
    useEquipped: true,
    setFilter4: ['AstralVoice'],
    setFilter2: ['BloodwingNocturne'],
  })
  database.enableFormulaValidation(validation)
  database.chars.getOrCreate('Billy')
  targetTurboVolt(database)
  database.wengines.new({
    ...initialWengine('DemaraBatteryMarkII'),
    location: 'Anby',
  })
  const ids = addSearchDiscs(database, {
    1: 'Anby',
    2: 'Anby',
    3: 'Anby',
    4: 'Anby',
    5: 'Anby',
    6: 'Anby',
  })
  database.discs.set(ids[1], {
    substats: [
      { key: 'hp_', upgrades: 3 },
      { key: 'def', upgrades: 2 },
      { key: 'def_', upgrades: 2 },
      { key: 'anomProf', upgrades: 2 },
    ],
  })
  const candidate = addDisc(database, '1', {
    setKey: 'BloodwingNocturne',
    level: 12,
    substats: [
      { key: 'atk', upgrades: 5 },
      { key: 'crit_', upgrades: 1 },
      { key: 'crit_dmg_', upgrades: 1 },
      { key: 'atk_', upgrades: 1 },
    ],
  })
  const other = addDisc(database, '5', {
    setKey: 'AstralVoice',
    level: 15,
    location: 'Billy',
    substats: [
      { key: 'atk', upgrades: 6 },
      { key: 'crit_', upgrades: 1 },
      { key: 'crit_dmg_', upgrades: 1 },
      { key: 'def', upgrades: 1 },
    ],
  })
  const current = (await calculateAgent(database, 'Anby'))!.value!
  database.optimizationGoals.put({
    ...hitGoalSetup(
      database,
      'Anby',
      database.teams.get('Anby')!.frames[0].ref
    ),
    minimum: current + 0.01,
  })
  const before = structuredClone(database.discs.values)
  render(app(database, <PagePlan />, '/plan'))
  fireEvent.click(
    await screen.findByRole('button', { name: 'Check unfinished discs' })
  )
  expect(
    await screen.findByText('This build misses a set requirement.')
  ).toBeTruthy()
  expect(screen.getByText(/Searched other slots for 1 of 1/)).toBeTruthy()
  const example = within(
    screen.getByRole('region', { name: 'With other gear' })
  )
  expect(example.getByText('Can meet the goal')).toBeTruthy()
  expect(example.getByText(/Goal chance/)).toBeTruthy()
  expect(example.getByText(/Average .* DMG/)).toBeTruthy()
  expect(example.getByText(/^\+.*%$/)).toBeTruthy()
  expect(example.getByText(/Range/)).toBeTruthy()
  expect(
    example.getByText(new RegExp(`Slot 5.*${other}.*Billy.*${ids[5]}`))
  ).toBeTruthy()
  expect(screen.getByText(new RegExp(`Copy ${candidate}`))).toBeTruthy()
  expect(database.discs.values).toEqual(before)
  act(() => {
    database.discs.remove(other)
  })
  expect(screen.queryByRole('region', { name: 'With other gear' })).toBeNull()
  expect(await screen.findByText(/No eligible combination/)).toBeTruthy()
})
