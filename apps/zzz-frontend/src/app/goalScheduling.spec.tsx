import { act, fireEvent, render, screen, within } from '@testing-library/react'
import {
  goalSetup,
  hitGoalSetup,
  initialWengine,
  loadLiveImport,
} from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import PageHome from '@zenless-companion/zzz/page-home'
import PagePlan from '@zenless-companion/zzz/page-plan'
import { afterEach, expect, it, vi } from 'vitest'
import { addSearchDiscs } from './gearTestUtils'
import {
  linkGame,
  optimizeButton,
  renderOptimize,
  setupAnby,
  targetTurboVolt,
  testApp,
} from './optimizeTestUtils'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  localStorage.clear()
})

// Hold the coordinator's reply, including callbacks already in flight at abort.
function delayedSearches() {
  const replies: ((ids?: string[], remaining?: number) => void)[] = []
  vi.stubGlobal(
    'Worker',
    class {
      onmessage!: (event: MessageEvent) => void
      postMessage() {
        const receive = this.onmessage
        replies.push((ids, remaining = 0) => {
          const reply = (data: object) =>
            receive(new MessageEvent('message', { data }))
          if (!ids) return reply({ ty: 'err', msg: 'Calculation failed' })
          reply({
            ty: 'progress',
            total: 2,
            computed: 2 - remaining,
            remaining,
            skipped: 0,
            failed: 0,
          })
          reply({ ty: 'result', builds: [{ ids, value: 1 }] })
        })
      }
      terminate() {}
    }
  )
  return replies
}

function setup() {
  const { database } = setupAnby({})
  database.enableFormulaValidation(validation)
  targetTurboVolt(database)
  const discs = addSearchDiscs(database)
  const engine = database.wengines.new({
    ...initialWengine('DemaraBatteryMarkII'),
    location: 'Anby',
  })
  const ref = database.teams.get('Anby')!.frames[0].ref!
  database.optimizationGoals.put({
    ...hitGoalSetup(database, 'Anby', ref),
    minimum: 1e9,
  })
  return { database, discs, ids: [engine, ...Object.values(discs)] }
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
    await vi.dynamicImportSettled()
  })
}

it('updates equipped progress immediately and refreshes once after a Live Import burst', async () => {
  await loadLiveImport()
  const app = await testApp()
  const { database, discs, ids } = setup()
  const game = await linkGame(database)
  const replies = delayedSearches()
  render(app(database, <PageHome />))
  game.connect()
  const equipped = () => screen.getByText(/^Equipped .* DMG$/).textContent
  await screen.findByText(/^Equipped .* DMG$/)
  const before = equipped()
  await screen.findByText(/Checking owned gear/)
  await vi.waitFor(() => expect(replies).toHaveLength(1))
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  await act(async () => replies[0](ids))
  expect(screen.getByText(/Best owned/)).toBeTruthy()

  game.sync({ [discs[2]]: { location: 'Anby' } })
  expect(equipped()).not.toBe(before)
  expect(screen.queryByText(/Best owned/)).toBeNull()
  expect(screen.getByText(/Advice is out of date/)).toBeTruthy()
  await advance(200)
  game.sync({ [discs[4]]: { location: 'Anby' } })
  await advance(200)
  expect(replies).toHaveLength(1)
  await advance(1000)
  await act(async () => replies[1](ids))
  expect(screen.getByText(/Best owned/)).toBeTruthy()
  act(() => {
    database.charMeta.set('Anby', { description: 'Unrelated note' })
    // Restore the same comparison without its history. Recording the new
    // observation must also leave the completed advice alone.
    const goals = database.optimizationGoals
    goals.receive(
      { goals: [{ ...goals.get().goals[0], history: undefined }] },
      false
    )
  })
  expect(screen.getByText(/Best owned/)).toBeTruthy()
  // A gap starts a separate replacement check. The owned result stays
  // visible and an incomplete disc trial cannot justify farming.
  await advance(1000)
  expect(replies).toHaveLength(3)
  await act(async () => replies[2](ids, 1))
  expect(screen.getByText(/Partial Search/)).toBeTruthy()
  expect(screen.getByText(/Best owned/)).toBeTruthy()
  expect(screen.queryByText(/Farm discs/)).toBeNull()
  expect(screen.getByRole('button', { name: 'Retry disc check' })).toBeTruthy()
  await advance(1000)
  expect(replies).toHaveLength(3)
  expect(screen.getByRole('button', { name: 'Refresh advice' })).toBeTruthy()
})

it('yields to interactive Optimize, ignores the interrupted reply and resumes with the saved goal', async () => {
  const app = await testApp()
  const { database, ids } = setup()
  const replies = delayedSearches()
  await renderOptimize(database)
  render(app(database, <PageHome />))
  await screen.findByText(/Checking owned gear/)
  await vi.waitFor(() => expect(replies).toHaveLength(1))
  vi.useFakeTimers()
  fireEvent.click(optimizeButton())
  expect(screen.getByText(/Paused during Optimize/)).toBeTruthy()
  await advance(1000)
  await act(async () => replies[0](ids))
  expect(screen.queryByText(/Best owned/)).toBeNull()
  expect(replies).toHaveLength(2)
  await act(async () => replies[1](ids))
  await advance(1000)
  expect(screen.getByText(/Checking owned gear/)).toBeTruthy()
  await act(async () => replies[2](ids))
  expect(screen.getByText(/Best owned/)).toBeTruthy()
})

it('withholds partial advice and can retry a failure or cancel a manual refresh', async () => {
  const app = await testApp()
  const { database, ids } = setup()
  const replies = delayedSearches()
  render(app(database, <PageHome />))
  const click = (name: string) =>
    fireEvent.click(screen.getByRole('button', { name }))
  await vi.waitFor(() => expect(replies).toHaveLength(1), 5000)
  await act(async () => replies[0](ids, 1))
  expect(screen.queryByText(/Best owned/)).toBeNull()
  expect(screen.getByText(/Partial Search/)).toBeTruthy()
  click('Retry Search')
  await vi.waitFor(() => expect(replies).toHaveLength(2))
  await act(async () => replies[1]())
  expect(screen.getByText(/Search failed/)).toBeTruthy()
  click('Retry Search')
  await vi.waitFor(() => expect(replies).toHaveLength(3))
  await act(async () => replies[2](ids))
  expect(screen.getByText(/Best owned/)).toBeTruthy()
  click('Refresh advice')
  await vi.waitFor(() => expect(replies).toHaveLength(4))
  click('Cancel Search')
  await act(async () => replies[3](ids))
  expect(screen.getByText(/Search interrupted/)).toBeTruthy()
  expect(screen.queryByText(/Best owned/)).toBeNull()
})

it('shares an in-flight check across page visits but discards it on a database switch or goal edit', async () => {
  const app = await testApp()
  const first = setup()
  const second = setup()
  const replies = delayedSearches()
  const view = render(app(first.database, <PageHome />))
  await vi.waitFor(() => expect(replies).toHaveLength(1), 5000)
  view.rerender(app(first.database, <div>Other page</div>))
  view.rerender(app(first.database, <PagePlan />))
  await screen.findByText(/Checking owned gear/)
  expect(replies).toHaveLength(1)
  view.rerender(app(second.database, <PageHome />))
  await vi.waitFor(() => expect(replies).toHaveLength(2))
  await act(async () => replies[0](first.ids))
  expect(screen.queryByText(/Best owned/)).toBeNull()
  const goals = second.database.optimizationGoals
  act(() => {
    goals.put({ ...goals.get().goals[0], minimum: 2e9 })
  })
  await act(async () => replies[1](second.ids))
  expect(screen.queryByText(/Best owned/)).toBeNull()
  await vi.waitFor(() => expect(replies).toHaveLength(3))
  act(() => {
    goals.stop('Anby')
  })
  await act(async () => replies[2](second.ids))
  expect(screen.queryByText(/Best owned/)).toBeNull()
  expect(screen.queryByText(/Checking owned gear/)).toBeNull()
})

it('reuses completed advice across pages until the saved teammate changes off page', async () => {
  const app = await testApp()
  const { database, ids } = setup()
  const { chars, teams, optimizationGoals } = database
  chars.getOrCreate('Ellen')
  teams.getOrCreate('Ellen')
  teams.setTeammate('Ellen', 'Anby', 0)
  teams.setTargetHit('Ellen', { sheet: 'stat', name: 'atk', dim: 'final' })
  optimizationGoals.put({
    ...goalSetup(database, 'Anby', 'Ellen'),
    minimum: 1e9,
  })
  const replies = delayedSearches()
  const view = render(app(database, <PageHome />))
  await vi.waitFor(() => expect(replies).toHaveLength(1), 5000)
  await act(async () => replies[0](ids))
  const best = /^Best owned .* Final ATK$/
  const before = screen.getByText(best).textContent
  view.rerender(app(database, <div>Other page</div>))
  view.rerender(app(database, <PagePlan />))
  expect((await screen.findByText(best)).textContent).toBe(before)
  expect(replies).toHaveLength(1)

  view.rerender(app(database, <div>Other page</div>))
  chars.set('Ellen', { level: 20, promotion: 1, core: 0 })
  view.rerender(app(database, <PagePlan />))
  await screen.findByText(/^Equipped .* Final ATK$/)
  expect(screen.queryByText(best)).toBeNull()
  await vi.waitFor(() => expect(replies).toHaveLength(2))
  await act(async () => replies[1](ids))
  expect(screen.getByText(best).textContent).not.toBe(before)
})

it('keeps only one goal running and starts the waiting goal when the first is cancelled', async () => {
  const app = await testApp()
  const { database, ids } = setup()
  database.chars.getOrCreate('Billy')
  const engine = database.wengines.new({
    ...initialWengine('CannonRotor'),
    location: 'Billy',
  })
  const replies = delayedSearches()
  render(app(database, <PageHome />))
  await vi.waitFor(() => expect(replies).toHaveLength(1), 5000)
  act(() => {
    database.optimizationGoals.put({
      ...hitGoalSetup(database, 'Billy', {
        sheet: 'Billy',
        name: 'BasicAttackFullFirepower_0',
        dim: 'standardDmg',
      }),
      filters: database.optimizationGoals.get().goals[0].filters,
      minimum: 1e9,
    })
  })
  const goal = (agent: string) =>
    within(
      screen.getByRole('region', { name: `Optimization goal for ${agent}` })
    )
  await goal('Billy').findByText(/Waiting for another goal/)
  expect(replies).toHaveLength(1)
  fireEvent.click(goal('Anby').getByRole('button', { name: 'Cancel Search' }))
  await vi.waitFor(() => expect(replies).toHaveLength(2))
  await act(async () => replies[1]([engine, ...ids.slice(1)]))
  expect(goal('Billy').getByText(/Best owned/)).toBeTruthy()
  expect(goal('Anby').getByText(/Search interrupted/)).toBeTruthy()
})
