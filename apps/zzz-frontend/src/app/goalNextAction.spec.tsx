import { act, fireEvent, render, screen } from '@testing-library/react'
import { hitGoalSetup, initialWengine } from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import { calculateAgent } from '@zenless-companion/zzz/formula-ui'
import PageHome from '@zenless-companion/zzz/page-home'
import PagePlan from '@zenless-companion/zzz/page-plan'
import { Route, Routes } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { SolverWorker } from '../../../../tools/testing/SolverWorker'
import { addDisc, addSearchDiscs } from './gearTestUtils'
import { measurePenDisc } from './goalTestUtils'
import {
  setupAnby,
  targetTurboVolt,
  testApp,
  untrained,
} from './optimizeTestUtils'

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

const pages = (
  <Routes>
    <Route path="/" element={<PageHome />} />
    <Route path="/plan" element={<PagePlan />} />
  </Routes>
)
const action = (name: RegExp) =>
  screen.findByRole('link', { name }, { timeout: 5000 })

it('shows the same goal range on Home and Plan for a shared leveling suggestion', async () => {
  const app = await testApp()
  vi.stubGlobal('Worker', SolverWorker)
  const { database: db } = setupAnby({ allowRainbow: true })
  db.enableFormulaValidation(validation)
  const id = addDisc(db, '2', {
    substats: [
      { key: 'hp', upgrades: 1 },
      { key: 'def', upgrades: 1 },
      { key: 'hp_', upgrades: 1 },
    ],
  })
  const ref = { sheet: 'stat', name: 'pen', dim: 'final' } as const
  for (const agent of ['Anby', 'Billy'] as const) {
    db.chars.getOrCreate(agent)
    db.chars.set(agent, untrained)
    db.teams.getOrCreate(agent)
    db.teams.setTargetHit(agent, ref)
    const saved = hitGoalSetup(db, agent, ref)
    const current = (await calculateAgent(db, agent))!.value!
    db.optimizationGoals.put({
      ...saved,
      filters: {
        ...saved.filters,
        allowRainbow: true,
        setFilter2: [],
        setFilter4: [],
        optWengine: false,
      },
      minimum: current + 1,
    })
  }
  render(app(db, pages))
  await action(/View plan for Billy/)
  await action(/Already suggested for Anby/)
  const link = screen.getByRole('link', { name: /Level an owned disc/ })
  expect(link.getAttribute('href')).toContain(`copy=${id}`)
  expect(link.textContent).not.toContain(id)
  expect(screen.getByText('Goal chance 0%–100%')).toBeTruthy()
  expect(
    screen.getByText(/Best fourth substat for the goal/).textContent
  ).toContain('PEN')
  fireEvent.click(link)
  await screen.findByText('Goal chance 0%–100%')
  expect(document.activeElement).toBe(
    screen.getByRole('list', { name: 'Unfinished discs' }).firstElementChild
  )
  expect(document.activeElement?.textContent).not.toContain(id)
})

it('skips an affordable skill that does not change the saved hit', async () => {
  const app = await testApp()
  vi.stubGlobal('Worker', SolverWorker)
  const { database: db } = setupAnby({})
  db.enableFormulaValidation(validation)
  const ref = {
    sheet: 'Anby',
    name: 'EXSpecialAttackLightningBolt_0',
    dim: 'standardDmg',
  } as const
  db.teams.setTargetHit('Anby', ref)
  db.chars.set('Anby', { special: 2 })
  const minimum = (await calculateAgent(db, 'Anby'))!.value!
  db.plans.put({ ...db.chars.get('Anby')!, agent: 'Anby', basic: 2 })
  db.chars.set('Anby', { special: 1 })
  db.optimizationGoals.put({ ...hitGoalSetup(db, 'Anby', ref), minimum })
  db.accountData.set({
    items: [
      { id: 10, count: 10000000 },
      { id: 100113, count: 2 },
    ],
  })
  render(app(db, pages))
  await action(/Farm materials.*Special Attack/)
  expect(screen.queryByText(/Ready to upgrade/)).toBeNull()
})

it('follows stock for a planned skill that closes the gap and links directly to the step', async () => {
  const app = await testApp()
  vi.stubGlobal('Worker', SolverWorker)
  const { database: db } = setupAnby({})
  db.enableFormulaValidation(validation)
  targetTurboVolt(db)
  db.chars.set('Anby', { basic: 2 })
  const { value, target } = (await calculateAgent(db, 'Anby'))!
  db.plans.put({ ...db.chars.get('Anby')!, agent: 'Anby' })
  db.chars.set('Anby', { basic: 1 })
  db.optimizationGoals.put({
    ...hitGoalSetup(db, 'Anby', target.ref),
    minimum: value!,
  })
  render(app(db, pages))
  await action(/Check stock.*Basic Attack/)
  act(() => {
    db.accountData.set({ items: [] })
  })
  await action(/Farm materials.*Basic Attack/)
  // Same first skill step as goalProjection.spec.tsx and costs.test.ts.
  act(() => {
    db.accountData.set({
      items: [
        { id: 10, count: 10000000 },
        { id: 100113, count: 2 },
      ],
    })
  })
  const link = await action(/Ready to upgrade.*Basic Attack/)
  expect(screen.queryByText('Reached')).toBeNull()
  fireEvent.click(link)
  expect(await screen.findByText(/The plan would meet your goal/)).toBeTruthy()
  const step = await screen.findByRole('button', { name: /Basic Attack 1 → 2/ })
  expect(document.activeElement).toBe(step)
  fireEvent.click(step)
  expect(document.activeElement).toBe(
    screen.getByRole('combobox', { name: 'Basic Attack' })
  )
})

it('recalculates a roll with the planned skill and opens that exact copy in Plan', async () => {
  const app = await testApp()
  vi.stubGlobal('Worker', SolverWorker)
  const { database: db } = setupAnby({ allowRainbow: true })
  db.enableFormulaValidation(validation)
  targetTurboVolt(db)
  db.chars.set('Anby', { basic: 2 })
  const substats = (atk: number) => [
    { key: 'atk_' as const, upgrades: atk },
    { key: 'hp' as const, upgrades: 2 },
    { key: 'def' as const, upgrades: 2 },
    { key: 'def_' as const, upgrades: 2 },
  ]
  const id = addDisc(db, '2', {
    level: 15,
    location: 'Anby',
    substats: substats(3),
  })
  const { value, target } = (await calculateAgent(db, 'Anby'))!
  db.plans.put({ ...db.chars.get('Anby')!, agent: 'Anby' })
  db.chars.set('Anby', { basic: 1 })
  db.discs.set(id, { level: 12, substats: substats(2) })
  db.optimizationGoals.put({
    ...hitGoalSetup(db, 'Anby', target.ref),
    minimum: value!,
  })
  render(app(db, pages))
  const link = await action(/Level an owned disc.*Slot 2/)
  expect(link.getAttribute('href')).toContain(`copy=${id}`)
  expect(link.textContent).not.toContain(id)
  expect(link.getAttribute('href')).toContain('planned=1')
  // The skill is now affordable and useful even if the last roll misses.
  act(() => {
    db.accountData.set({
      items: [
        { id: 10, count: 10000000 },
        { id: 100113, count: 2 },
      ],
    })
  })
  const ready = await action(/Ready to upgrade.*Basic Attack/)
  fireEvent.click(ready)
  expect(await screen.findByText('Goal chance 25%')).toBeTruthy()
  expect(
    screen.getByRole('group', { name: 'Slot 2 · Equipped' }).textContent
  ).toContain('Lv. 12/15')
  expect(document.activeElement?.textContent).toContain('Basic Attack')
  expect(db.chars.get('Anby')?.basic).toBe(1)
  expect(db.discs.get(id)?.level).toBe(12)
})

it('prefers the planned skill with an owned swap to leveling a second copy', async () => {
  const app = await testApp()
  vi.stubGlobal('Worker', SolverWorker)
  const { database: db } = setupAnby({ allowRainbow: true, levelLow: 15 })
  db.enableFormulaValidation(validation)
  targetTurboVolt(db)
  db.wengines.new({
    ...initialWengine('DemaraBatteryMarkII'),
    location: 'Anby',
  })
  const ids = addSearchDiscs(db, {
    1: 'Anby',
    2: 'Anby',
    3: 'Anby',
    4: 'Anby',
    5: 'Anby',
    6: 'Anby',
  })
  db.chars.set('Anby', { basic: 2 })
  const { value, target } = (await calculateAgent(db, 'Anby'))!
  db.plans.put({ ...db.chars.get('Anby')!, agent: 'Anby' })
  db.chars.set('Anby', { basic: 1 })
  db.discs.set(ids[2], { location: '' })
  const copy = db.discs.get(ids[2])!
  addDisc(db, '2', { setKey: copy.setKey, level: 12, substats: copy.substats })
  db.optimizationGoals.put({
    ...hitGoalSetup(db, 'Anby', target.ref),
    minimum: value!,
  })
  render(app(db, pages))
  const link = await action(/Check stock.*Basic Attack/)
  expect(link.getAttribute('href')).toContain('gear=replacement')
  fireEvent.click(link)
  await screen.findByText('Gear and swaps')
  fireEvent.click(screen.getByText('Gear and swaps'))
  expect(
    screen.getByRole('group', { name: 'Slot 2 · Empty slot' }).textContent
  ).toMatch(/^Slot 2 · Empty slotAstral VoiceATK/)
  expect(document.body.textContent).not.toContain(ids[2])
  expect(document.activeElement?.textContent).toContain('Basic Attack')
})

it('opens a replacement profile, withdraws farming for a new copy and reopens after a real gear loss', async () => {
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
  const ids = addSearchDiscs(db, {
    1: 'Anby',
    2: 'Anby',
    3: 'Anby',
    5: 'Anby',
    6: 'Anby',
  })
  db.discs.remove(ids[4])
  const { minimum, original } = await measurePenDisc(db)
  db.optimizationGoals.put({ ...hitGoalSetup(db, 'Anby', ref), minimum })
  const home = render(app(db, pages))
  const farm = /Farm discs.*Astral Voice.*Slot 4.*ATK%/
  fireEvent.click(await action(farm))
  expect(
    await screen.findByRole('region', { name: 'Example disc for slot 4' })
  ).toBeTruthy()
  expect(screen.getByText('PEN × 3')).toBeTruthy()
  home.unmount()
  render(app(db, pages))
  await action(farm)
  let id = ''
  act(() => {
    id = db.discs.new({ ...original, location: '' })
  })
  expect(screen.queryByRole('link', { name: farm })).toBeNull()
  await action(/Ready to equip for Anby/)
  act(() => {
    db.discs.set(id, { location: 'Anby' })
  })
  expect(await screen.findByText('Reached')).toBeTruthy()
  expect(screen.queryByText(/Ready to equip/)).toBeNull()
  act(() => {
    db.discs.set(id, { location: '' })
  })
  await action(/Ready to equip for Anby/)
  act(() => {
    db.optimizationGoals.put({
      ...db.optimizationGoals.get().goals[0],
      minimum: 1e9,
    })
  })
  const review = await action(/Review disc options/)
  expect(screen.queryByRole('link', { name: farm })).toBeNull()
  fireEvent.click(review)
  expect(
    await screen.findByText('No new disc tested can reach this goal.')
  ).toBeTruthy()
  expect(
    screen.queryByRole('region', { name: /Example disc for slot/ })
  ).toBeNull()
})

it('requires leveling a proposed W-Engine that only meets the saved level floor after upgrades', async () => {
  const app = await testApp()
  vi.stubGlobal('Worker', SolverWorker)
  const { database: db } = setupAnby({ optWengine: true, wlevelLow: 60 })
  db.enableFormulaValidation(validation)
  targetTurboVolt(db)
  const { value, target } = (await calculateAgent(db, 'Anby'))!
  db.wengines.new({
    ...initialWengine('SteamOven'),
    level: 50,
    modification: 4,
  })
  db.plans.put({
    ...db.chars.get('Anby')!,
    agent: 'Anby',
    wengine: initialWengine('SteamOven'),
  })
  db.optimizationGoals.put({
    ...hitGoalSetup(db, 'Anby', target.ref),
    minimum: value! + 1,
  })
  render(app(db, pages))
  const link = await action(/Check stock.*W-Engine/)
  fireEvent.click(link)
  expect(await screen.findByText('The plan would meet your goal.')).toBeTruthy()
  expect(screen.queryByText(/Swap alone/)).toBeNull()
})

it('weighs a higher goal chance from an affordable skill against rolling now', async () => {
  const app = await testApp()
  vi.stubGlobal('Worker', SolverWorker)
  const { database: db } = setupAnby({ allowRainbow: true })
  db.enableFormulaValidation(validation)
  targetTurboVolt(db)
  const substats = (atk: number) => [
    { key: 'atk_' as const, upgrades: atk },
    { key: 'hp' as const, upgrades: 2 },
    { key: 'def' as const, upgrades: 2 },
    { key: 'def_' as const, upgrades: 2 },
  ]
  const id = addDisc(db, '2', {
    level: 15,
    location: 'Anby',
    substats: substats(3),
  })
  const { value, target } = (await calculateAgent(db, 'Anby'))!
  db.discs.set(id, { location: '', level: 12, substats: substats(2) })
  db.plans.put({ ...db.chars.get('Anby')!, agent: 'Anby', basic: 2 })
  db.optimizationGoals.put({
    ...hitGoalSetup(db, 'Anby', target.ref),
    minimum: value!,
  })
  render(app(db, pages))
  const roll = await action(/Level an owned disc/)
  expect(roll.getAttribute('href')).not.toContain('planned=1')
  act(() => {
    db.accountData.set({
      items: [
        { id: 10, count: 10000000 },
        { id: 100113, count: 2 },
      ],
    })
  })
  const ready = await action(/Ready to upgrade.*Basic Attack/)
  expect(ready.getAttribute('href')).toContain('planned=1')
})
