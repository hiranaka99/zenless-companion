import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import {
  hitGoalSetup,
  initialWengine,
  loadLiveImport,
} from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import { calculateAgent } from '@zenless-companion/zzz/formula-ui'
import PageHome from '@zenless-companion/zzz/page-home'
import PagePlan from '@zenless-companion/zzz/page-plan'
import { Route, Routes } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { SolverWorker } from '../../../../tools/testing/SolverWorker'
import { addDisc, addSearchDiscs } from './gearTestUtils'
import {
  linkGame,
  setupAnby,
  targetTurboVolt,
  testApp,
} from './optimizeTestUtils'

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

async function setup() {
  vi.stubGlobal('Worker', SolverWorker)
  const { database, configId } = setupAnby({ useEquipped: true })
  database.enableFormulaValidation(validation)
  targetTurboVolt(database)
  const discIds = addSearchDiscs(database, {
    1: 'Anby',
    2: 'Anby',
    3: 'Anby',
    4: 'Anby',
    5: 'Anby',
    6: 'Anby',
  })
  const wengineId = database.wengines.new({
    ...initialWengine('DemaraBatteryMarkII'),
    location: 'Anby',
  })
  database.optConfigs.newOrSetGeneratedBuildList(configId, {
    buildDate: 1,
    builds: [{ discIds, wengineId, value: 42 }],
  })
  const results = database.generatedBuildList.values
  const score = (await calculateAgent(database, 'Anby'))!.value!
  const ref = database.teams.get('Anby')!.frames[0].ref!
  database.optimizationGoals.put({
    ...hitGoalSetup(database, 'Anby', ref),
    minimum: score,
  })
  database.teams.set('Anby', { enemyDef: 50000 })
  database.discs.set(discIds[2], { location: 'Billy' })
  const old = addDisc(database, '2', { location: 'Anby' })
  return { database, results, old, disc: discIds[2] }
}

const pages = (
  <Routes>
    <Route path="/" element={<PageHome />} />
    <Route path="/plan" element={<PagePlan />} />
  </Routes>
)
const click = async (name: string) =>
  fireEvent.click(await screen.findByRole('button', { name }))

it('shows no second gap when the best owned build is already equipped', async () => {
  const app = await testApp()
  const { database, disc } = await setup()
  database.discs.set(disc, { location: 'Anby' })
  database.optimizationGoals.put({
    ...database.optimizationGoals.get().goals[0],
    minimum: 1e9,
  })
  render(app(database, pages, '/plan'))
  await click('Optimization goal for Anby')
  await click('Search owned gear')
  expect(await screen.findByText('Best owned build equipped')).toBeTruthy()
  expect(screen.queryByText(/short of the goal/)).toBeNull()
  expect(screen.getByText('View all pieces')).toBeTruthy()
})

it('shows the equipped value once and a direct Plan link on Home', async () => {
  const app = await testApp()
  const { database, disc } = await setup()
  database.discs.set(disc, { location: 'Anby' })
  database.optimizationGoals.put({
    ...database.optimizationGoals.get().goals[0],
    minimum: 1e9,
  })
  render(app(database, pages, '/'))
  const goal = within(
    await screen.findByRole('region', { name: 'Optimization goal for Anby' })
  )
  expect(
    await goal.findByRole('link', { name: 'Review disc options' })
  ).toBeTruthy()
  // Rounded down, and with both amounts for a screen reader.
  expect(goal.getByText('0%')).toBeTruthy()
  expect(goal.getByText(/^Equipped .* DMG$/)).toBeTruthy()
  expect(goal.queryByText(/short of the goal/)).toBeNull()
  expect(goal.queryByText(/Best owned .* DMG/)).toBeNull()
  expect(
    goal.getByRole('link', { name: 'View plan for Anby' }).getAttribute('href')
  ).toContain('/plan?goal=Anby')
})

it('labels the best owned value and remaining gap in the saved stat', async () => {
  const app = await testApp()
  const { database } = await setup()
  database.optimizationGoals.put({
    ...hitGoalSetup(database, 'Anby', {
      sheet: 'stat',
      name: 'atk',
      dim: 'final',
    }),
    minimum: 1e9,
  })
  render(app(database, pages, '/plan?goal=Anby'))
  await click('Search owned gear')
  expect((await screen.findByText(/^Best owned /)).textContent).toMatch(
    / Final ATK$/
  )
  expect(screen.getByText(/Final ATK short of the goal/)).toBeTruthy()
})

it('only advances equipped progress after reviewing and confirming the owned swap, then reopens on undo', async () => {
  const app = await testApp()
  const { database, results, old, disc } = await setup()
  render(app(database, pages))
  await click('Search owned gear')
  const ready = await screen.findByRole('link', {
    name: 'Ready to equip for Anby',
  })
  expect(screen.queryByText('Reached')).toBeNull()
  expect(database.generatedBuildList.values).toEqual(results)
  fireEvent.click(ready)
  expect(await screen.findByText(/Best owned .* DMG/)).toBeTruthy()
  expect(document.activeElement).toBe(
    await screen.findByRole('button', { name: 'Review goal build' })
  )
  await click('Review goal build')
  const review = within(await screen.findByRole('dialog'))
  expect(review.getByText('Worn by Billy')).toBeTruthy()
  expect(review.getByText('Goes to Billy')).toBeTruthy()
  expect(database.discs.get(disc)?.location).toBe('Billy')
  fireEvent.click(review.getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByText('Reached')).toBeNull()
  await click('Review goal build')
  act(() => {
    database.charMeta.set('Billy', { keepGear: true })
  })
  expect(screen.queryByRole('dialog')).toBeNull()
  await click('Search owned gear')
  expect(await screen.findByText(/No owned build matches/)).toBeTruthy()
  act(() => {
    database.charMeta.set('Billy', { keepGear: false })
  })
  await click('Search owned gear')
  await click('Review goal build')
  await click('Equip 1 disc')
  expect(await screen.findByText('Reached')).toBeTruthy()
  expect(database.discs.get(disc)?.location).toBe('Anby')
  expect(database.discs.get(old)?.location).toBe('Billy')
  await click('Undo goal build on Anby')
  await waitFor(() => expect(screen.queryByText('Reached')).toBeNull())
  expect(database.discs.get(disc)?.location).toBe('Billy')
  // Confirming also keeps a Before copy. The linked Optimize list stays intact.
  const config = database.optConfigs.get(
    database.teams.get('Anby')!.teammates[0].optConfigId
  )
  expect(database.generatedBuildList.get(config?.generatedBuildListId)).toEqual(
    results[0]
  )
})

it('keeps a below-goal swap checklist open until Live Import reports the change', async () => {
  await loadLiveImport()
  const app = await testApp()
  const { database, old, disc } = await setup()
  database.optimizationGoals.put({
    ...database.optimizationGoals.get().goals[0],
    minimum: 1e9,
  })
  const game = await linkGame(database)
  render(app(database, pages, '/plan?goal=Anby'))
  game.connect()
  await click('Search owned gear')
  expect(await screen.findByText(/DMG short of the goal/)).toBeTruthy()
  expect(screen.queryByText('Ready to equip')).toBeNull()
  await click('Show swaps for goal build')
  const review = within(await screen.findByRole('dialog'))
  expect(review.getByText('Worn by Billy')).toBeTruthy()
  expect(database.discs.get(disc)?.location).toBe('Billy')
  game.sync({ [disc]: { location: 'Anby' }, [old]: { location: 'Billy' } })
  expect(await review.findByText('Equipped goal build on Anby.')).toBeTruthy()
  expect(database.discs.get(disc)?.location).toBe('Anby')
  expect(screen.queryByText(/Best owned/)).toBeNull()
})

it('distinguishes an interrupted Search from a blocking stat limit on retry', async () => {
  const app = await testApp()
  const { database } = await setup()
  const goal = database.optimizationGoals.get().goals[0]
  database.optimizationGoals.put({
    ...goal,
    filters: {
      ...goal.filters,
      statFilters: [
        {
          tag: { q: 'atk', qt: 'initial' },
          value: 1,
          isMax: true,
          disabled: false,
        },
      ],
    },
  })
  render(app(database, pages, '/plan?goal=Anby'))
  await click('Search owned gear')
  fireEvent.click(screen.getByRole('button', { name: 'Cancel Search' }))
  expect(screen.getByText(/Search interrupted/)).toBeTruthy()
  await click('Retry Search')
  expect(
    await screen.findByText('No build can reach your stat limits.')
  ).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Review goal build' })).toBeNull()
})
