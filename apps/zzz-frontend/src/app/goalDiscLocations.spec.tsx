import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { hitGoalSetup, initialWengine } from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import PageDiscs from '@zenless-companion/zzz/page-discs'
import PagePlan from '@zenless-companion/zzz/page-plan'
import {
  type DiscStage,
  DiscStages,
} from '@zenless-companion/zzz/page-plan/today'
import { Route, Routes } from 'react-router-dom'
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
  render(
    app(
      db,
      <Routes>
        <Route path="/plan" element={plan} />
        <Route path="/discs" element={<PageDiscs />} />
      </Routes>,
      '/plan?goal=Anby&gear=replacement'
    )
  )
  const example = within(
    await screen.findByRole(
      'region',
      { name: `Example disc for slot ${slot}` },
      { timeout: 5000 }
    )
  )
  return { db, example }
}

it('shows the other Routine Cleanup drop with the replacement', async () => {
  const { example } = await openReplacement()
  expect(
    example.getByRole('group', { name: 'Slot 4 · Empty slot' }).textContent
  ).toMatch(/Astral Voice.*ATK%/)
  expect(example.getByText(/PEN ×/)).toBeTruthy()
  expect(example.getByText(/Also drops Branch & Blade Song.*3\.4/)).toBeTruthy()
  expect(example.queryByText(/Also drops Swing Jazz/)).toBeNull()
})

it('pairs Bloodwing Nocturne with Monument of the Star', async () => {
  const { example } = await openReplacement(6)
  expect(
    example.getByRole('group', { name: 'Slot 6 · Empty slot' }).textContent
  ).toMatch(/Bloodwing Nocturne.*ATK%/)
  expect(example.getByText(/PEN ×/)).toBeTruthy()
  expect(example.getByText(/Also drops Monument of the Star/)).toBeTruthy()
})

it('withdraws a stale pairing as soon as the account reports another game version', async () => {
  const { db, example } = await openReplacement()
  const report = (gameVersion: string) =>
    act(() => {
      db.accountData.receive({ version: 1, gameVersion })
    })
  report('3.4')
  expect(example.getByText(/Also drops Branch & Blade Song/)).toBeTruthy()
  report('3.5')
  expect(example.queryByText(/Also drops Branch & Blade Song/)).toBeNull()
  expect(
    example.getByText(/Astral Voice.*only verified for ZZZ 3\.4/)
  ).toBeTruthy()
  expect(
    example.getByRole('group', { name: 'Slot 4 · Empty slot' }).textContent
  ).toMatch(/Astral Voice.*ATK%/)
})

// Synthetic drop tables exercise combinations absent from the bundled data.
it('lists every distinct pair for the set and skips unrelated sets', async () => {
  const { example } = await openReplacement(4, [
    { id: '12251001', sets: ['AstralVoice', 'SwingJazz'] },
    { id: '12251002', sets: ['FangedMetal', 'HormonePunk'] },
    { id: '12251008', sets: ['BranchBladeSong', 'AstralVoice'] },
  ])
  expect(example.getByText(/Also drops Swing Jazz/)).toBeTruthy()
  expect(example.getByText(/Also drops Branch & Blade Song/)).toBeTruthy()
  expect(example.queryByText(/Also drops Fanged Metal/)).toBeNull()
})

it('flags conflicting drop tables and only lists undisputed pairs once', async () => {
  const { example } = await openReplacement(4, [
    { id: '12251001', sets: ['AstralVoice', 'SwingJazz'] },
    { id: '12251001', sets: ['SwingJazz', 'ChaoticMetal'] },
    { id: '12251008', sets: ['AstralVoice', 'BranchBladeSong'] },
    { id: '12251008', sets: ['BranchBladeSong', 'AstralVoice'] },
  ])
  expect(
    example.getByText(/conflicting drop data for Astral Voice/i)
  ).toBeTruthy()
  expect(example.queryByText(/Also drops Swing Jazz/)).toBeNull()
  expect(example.getByText(/Also drops Branch & Blade Song/)).toBeTruthy()
  expect(
    example.getByRole('group', { name: 'Slot 4 · Empty slot' }).textContent
  ).toMatch(/Astral Voice.*ATK%/)
})

it('opens the Watchlist with both sets and all slots for a Plan example', async () => {
  const { db, example } = await openReplacement()
  const preferences = db.discFarming.get()
  fireEvent.click(
    example.getByRole('link', {
      name: 'Open Watchlist for Anby · Astral Voice + Branch & Blade Song',
    })
  )
  const set = await screen.findByRole('combobox', {
    name: 'Disc set',
  })
  expect(set.textContent).toBe('Astral Voice')
  const paired = screen.getByRole<HTMLInputElement>('checkbox', {
    name: 'Include paired set (Branch & Blade Song)',
  })
  expect(paired.checked).toBe(true)
  const heading = screen.getByText(/Anby’s Plan goal.*Astral Voice.*Slot 4/)
  expect(document.activeElement).toBe(heading)
  expect(heading.textContent).toContain('ATK%')
  expect(screen.getByRole('combobox', { name: 'Agent' }).textContent).toBe(
    'All'
  )
  expect(
    screen.getByRole<HTMLSelectElement>('combobox', { name: 'Slot' }).value
  ).toBe('')
  expect(screen.getByRole('region', { name: 'Anby' }).textContent).toContain(
    'Astral Voice'
  )
  expect(db.discFarming.get()).toEqual(preferences)
})

it('keeps a Plan profile without a verified pair readable and offers a way out after archiving', async () => {
  const { db, example } = await openReplacement(6, [])
  expect(
    example.getByText('No verified pair for Bloodwing Nocturne.')
  ).toBeTruthy()
  fireEvent.click(
    example.getByRole('link', { name: 'Open Watchlist for Anby' })
  )
  const agent = await screen.findByRole('combobox', {
    name: 'Agent',
  })
  expect(agent.textContent).toBe('Anby')
  expect(screen.getByRole('combobox', { name: 'Disc set' }).textContent).toBe(
    'All'
  )
  expect(
    screen.getByText(/Anby’s Plan goal.*Bloodwing Nocturne.*Slot 6/).textContent
  ).toContain('ATK%')
  expect(screen.queryByText(/No verified pair/)).toBeNull()
  act(() => {
    db.optimizationGoals.archive('Anby')
  })
  expect(screen.queryByText(/Anby’s Plan goal.*Bloodwing/)).toBeNull()
  expect(screen.getByText(/This Plan goal is no longer active/)).toBeTruthy()
  fireEvent.click(screen.getByRole('link', { name: 'Show the full guide' }))
  expect(screen.queryByText(/This Plan goal is no longer active/)).toBeNull()
  expect(screen.getByText('No watched Agents yet')).toBeTruthy()
  expect(db.discFarming.get().manual).toEqual([])
})
