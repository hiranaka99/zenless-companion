import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import {
  hitGoalSetup,
  initialWengine,
  ZzzDatabase,
} from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import { calculateAgent } from '@zenless-companion/zzz/formula-ui'
import PageHome from '@zenless-companion/zzz/page-home'
import PagePlan from '@zenless-companion/zzz/page-plan'
import { Route, Routes } from 'react-router-dom'
import { expect, it } from 'vitest'
import { addDisc, addSearchDiscs } from './gearTestUtils'
import { setupAnby, targetTurboVolt, testApp } from './optimizeTestUtils'

const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>('button', { name })
const threshold = (value: number) =>
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Minimum DMG' }), {
    target: { value: String(value) },
  })
const pages = (
  <Routes>
    <Route path="/plan" element={<PagePlan />} />
    <Route path="/" element={<PageHome />} />
  </Routes>
)

it('tracks an own hit independently of Optimize, reaches the exact minimum and reopens after a real gear change', async () => {
  const app = await testApp()
  const { database } = setupAnby({})
  database.enableFormulaValidation(validation)
  const disc = addDisc(database, '2', { location: 'Anby', level: 15 })
  targetTurboVolt(database)
  const score = (await calculateAgent(database, 'Anby'))!.value!
  database.teams.setTargetHits('Anby', [])
  const plan = render(app(database, pages, '/plan'))
  fireEvent.click(button('Track a target'))
  const search = screen.getByRole('combobox', {
    name: 'Choose an Agent for a goal',
  })
  fireEvent.change(search, { target: { value: 'Anby' } })
  fireEvent.keyDown(search, { key: 'Enter' })
  const hit = await screen.findByRole('combobox', { name: 'Search targets' })
  // char_Anby_gen.json, basic.BasicAttackTurboVolt.params
  fireEvent.change(hit, { target: { value: 'turbo volt' } })
  fireEvent.keyDown(hit, { key: 'Home' })
  fireEvent.keyDown(hit, { key: 'Enter' })
  const preview = within(await screen.findByRole('dialog'))
  expect(preview.getByText(/Equipped .* DMG/)).toBeTruthy()
  expect(preview.getByText(/Turbo Volt/)).toBeTruthy()
  threshold(0)
  expect(button('Save goal').disabled).toBe(true)
  threshold(score + 0.0001)
  fireEvent.click(button('Save goal'))
  expect(await screen.findByText('Less than 0.01 DMG to go')).toBeTruthy()
  expect(database.plans.isEmpty).toBe(true)
  expect(database.teams.get('Anby')!.frames[0].ref).toBeUndefined()
  const summary = button('Optimization goal for Anby')
  expect(summary.getAttribute('aria-expanded')).toBe('false')
  expect(screen.queryByRole('button', { name: 'Edit minimum' })).toBeNull()
  fireEvent.click(summary)
  expect(summary.getAttribute('aria-expanded')).toBe('true')
  fireEvent.click(button('Fight & filters'))
  expect(screen.getByText(/Enemy DEF/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Score history' })).toBeNull()
  fireEvent.click(button('Edit minimum'))
  const edit = within(await screen.findByRole('dialog'))
  // The goal behind the dialog already shows its fight and filters.
  expect(edit.queryByText(/Enemy DEF|Changed settings/)).toBeNull()
  threshold(score)
  fireEvent.click(button('Save goal'))
  expect(await screen.findByText('Reached')).toBeTruthy()
  fireEvent.click(button('Score history'))
  expect(screen.queryByText(/Enemy DEF/)).toBeNull()
  expect(screen.getByRole('list', { name: 'Equipped history' })).toBeTruthy()
  fireEvent.click(summary)
  expect(screen.queryByRole('list', { name: 'Equipped history' })).toBeNull()
  plan.unmount()
  database.teams.set('Anby', { enemyDef: 50000 })

  const loaded = new ZzzDatabase(1, database.storage)
  const account = render(app(loaded, pages))
  expect(await screen.findByText('Reached')).toBeTruthy()
  act(() => {
    loaded.discs.set(disc, { location: '' })
  })
  await waitFor(() => expect(screen.queryByText('Reached')).toBeNull())
  expect(screen.queryByText(/DMG to go/)).toBeNull()
  const empty = new ZzzDatabase(2, createTestSandboxStorage())
  account.rerender(app(empty, pages))
  expect(screen.queryByText(/^Equipped .* DMG$/)).toBeNull()
  account.rerender(app(loaded, pages))
  const link = await screen.findByRole('link', { name: 'View plan for Anby' })
  fireEvent.click(link)
  const goal = await screen.findByRole('region', {
    name: 'Optimization goal for Anby',
  })
  expect(goal.contains(document.activeElement)).toBe(true)
  expect(within(goal).getByText(/^Equipped .* DMG$/)).toBeTruthy()
  fireEvent.click(button('Stop tracking'))
  fireEvent.click(button('Delete goal'))
  expect(screen.queryByText(/^Equipped .* DMG$/)).toBeNull()
})

it('adds a hit to an existing plan without claiming ownership, then follows restored squad members', async () => {
  const app = await testApp()
  const database = new ZzzDatabase(1, createTestSandboxStorage())
  database.teams.set('Anby', {
    teammates: [{ characterKey: 'Anby' }, { characterKey: 'Ellen' }],
  })
  const plan = render(app(database, pages, '/plan'))
  fireEvent.click(button('Add an Agent'))
  const search = screen.getByRole('combobox', { name: 'Find an Agent' })
  fireEvent.change(search, { target: { value: 'Anby' } })
  fireEvent.keyDown(search, { key: 'Enter' })
  const materialPlan = database.plans.get()
  fireEvent.click(button('Track a target for Anby'))
  const hit = await screen.findByRole('combobox', { name: 'Search targets' })
  fireEvent.change(hit, { target: { value: 'turbo volt' } })
  fireEvent.keyDown(hit, { key: 'Home' })
  fireEvent.keyDown(hit, { key: 'Enter' })
  expect(screen.queryByText(/Equipped .* DMG/)).toBeNull()
  threshold(1)
  fireEvent.click(button('Save goal'))
  expect(await screen.findByText('Needs review')).toBeTruthy()
  expect(screen.getByText(/Add Anby to your roster/)).toBeTruthy()
  expect(database.plans.get()).toEqual(materialPlan)
  expect(database.chars.size).toBe(0)
  plan.unmount()
  render(app(database, pages))
  expect(await screen.findByText('Needs review')).toBeTruthy()
  act(() => {
    database.chars.getOrCreate('Anby')
  })
  expect(await screen.findByText('Needs review')).toBeTruthy()
  act(() => {
    database.chars.getOrCreate('Ellen')
  })
  expect(await screen.findByText(/Equipped .* DMG/)).toBeTruthy()
  expect(screen.queryByText('Needs review')).toBeNull()
})

it('keeps the minimum and the exact missing W-Engine hit through reload without replacing Search results', async () => {
  const app = await testApp()
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.chars.getOrCreate('Billy')
  // Cannon Rotor's additional hit, as in optimizeEquip.spec.tsx.
  const engine = db.wengines.new(initialWengine('CannonRotor'))
  const config = db.optConfigs.new()
  db.teams.setTeammateOptConfigId('Billy', 'Billy', config)
  db.optConfigs.newOrSetGeneratedBuildList(config, {
    buildDate: 1,
    builds: [{ discIds: addSearchDiscs(db), wengineId: engine, value: 42 }],
  })
  const results = db.generatedBuildList.values
  expect(results).toHaveLength(1)
  db.optimizationGoals.put({
    ...hitGoalSetup(db, 'Billy', {
      sheet: 'CannonRotor',
      name: 'damage',
      dim: 'standardDmg',
    }),
    minimum: 678,
  })
  const loaded = new ZzzDatabase(1, db.storage, validation)
  render(app(loaded, pages))
  const row = within(
    await screen.findByRole('region', { name: 'Optimization goal for Billy' })
  )
  expect(await row.findByText('Needs review')).toBeTruthy()
  expect(row.queryByText(/Equipped .* DMG/)).toBeNull()
  act(() => {
    loaded.wengines.set(engine, { location: 'Billy' })
  })
  expect(await row.findByText(/Equipped .* DMG/)).toBeTruthy()
  expect(row.getByText('Minimum 678 DMG')).toBeTruthy()
  expect(row.queryByText('Needs review')).toBeNull()
  expect(loaded.generatedBuildList.values).toEqual(results)
})
