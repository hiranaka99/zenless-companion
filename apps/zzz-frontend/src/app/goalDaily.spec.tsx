import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { hitGoalSetup, initialWengine } from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import { calculateAgent } from '@zenless-companion/zzz/formula-ui'
import PageDiscs from '@zenless-companion/zzz/page-discs'
import PageHome from '@zenless-companion/zzz/page-home'
import PagePlan from '@zenless-companion/zzz/page-plan'
import { Link, Route, Routes, useNavigate } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { SolverWorker } from '../../../../tools/testing/SolverWorker'
import { addDisc, addSearchDiscs } from './gearTestUtils'
import { setupAnby, testApp, untrained } from './optimizeTestUtils'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  localStorage.clear()
})

function FarmingPage() {
  const navigate = useNavigate()
  return (
    <>
      <button type="button" onClick={() => navigate(-1)}>
        Browser back
      </button>
      <PageDiscs />
    </>
  )
}

const pages = (
  <Routes>
    <Route path="/" element={<PageHome />} />
    <Route path="/discs" element={<FarmingPage />} />
    <Route
      path="/plan"
      element={
        <>
          <Link to="/">Back to Home</Link>
          <PagePlan />
        </>
      }
    />
  </Routes>
)
const back = () =>
  fireEvent.click(screen.getByRole('link', { name: 'Back to Home' }))
const daily = () => screen.getByRole('list', { name: 'To farm today' })
/** The Battery Charge that today's tasks take together. */
const spend = () =>
  within(daily())
    .getAllByRole('listitem')
    .reduce((sum, { textContent }) => {
      const [, amount = 0] =
        textContent.match(/(\d+) Battery today/) ??
        textContent.match(/(\d+) Battery(?! total)/) ??
        []
      return sum + Number(amount)
    }, 0)

async function openHunts() {
  const app = await testApp()
  vi.stubGlobal('Worker', SolverWorker)
  const { database: db } = setupAnby({})
  db.enableFormulaValidation(validation)
  const ref = { sheet: 'stat', name: 'pen', dim: 'final' } as const
  for (const [agent, set, engine] of [
    ['Anby', 'AstralVoice', 'DemaraBatteryMarkII'],
    ['Ellen', 'BranchBladeSong', 'DeepSeaVisitor'],
    ['Billy', 'SwingJazz', 'TheBrimstone'],
  ] as const) {
    db.chars.getOrCreate(agent)
    db.chars.set(agent, untrained)
    db.teams.getOrCreate(agent)
    db.teams.setTargetHit(agent, ref)
    db.wengines.new({ ...initialWengine(engine), location: agent })
    const ids = addSearchDiscs(db, {
      1: agent,
      2: agent,
      3: agent,
      5: agent,
      6: agent,
    })
    for (const slot of [1, 2, 3] as const)
      db.discs.set(ids[slot], { setKey: set })
    db.discs.remove(ids[4])
    const config = db.optConfigs.new({
      slot4: ['atk_'],
      setFilter4: [set],
      setFilter2: ['BloodwingNocturne'],
      optWengine: false,
    })
    db.teams.setTeammateOptConfigId(agent, agent, config)
    const saved = hitGoalSetup(db, agent, ref)
    db.optimizationGoals.put({ ...saved, minimum: 1 })
  }
  render(app(db, pages))
  const hunts = () =>
    within(screen.getByRole('region', { name: 'Optional disc hunting' }))
  await waitFor(() => expect(hunts().getAllByRole('link')).toHaveLength(3), {
    timeout: 10000,
  })
  return { db, hunts }
}

it('opens both Plan sets from a Home hunt and narrows the guide without changing priority', async () => {
  const { db, hunts } = await openHunts()
  act(() => {
    db.discFarming.set({
      manual: ['Grace'],
      rules: [
        {
          agent: 'Grace',
          name: 'Spare build',
          future: true,
          enabled: true,
          sets: ['AstralVoice'],
          slots: ['1'],
          mains: {},
          required: [],
          preferred: [],
          starting: 0,
        },
      ],
    })
  })
  const preferences = db.discFarming.get()
  const order = () => db.optimizationGoals.get().goals.map(({ agent }) => agent)
  const priority = order()
  fireEvent.click(
    hunts().getByRole('link', {
      name: 'Open Watchlist for Ellen · Branch & Blade Song + Astral Voice',
    })
  )
  const agent = await screen.findByRole('combobox', {
    name: 'Agent',
  })
  expect(agent.textContent).toBe('All')
  const profile = (name: string) => screen.queryByRole('region', { name })
  expect(profile('Grace')?.textContent).toContain('Spare build')
  expect(profile('Ellen')?.textContent).toContain('Branch & Blade Song')
  expect(profile('Anby')?.textContent).toContain('Astral Voice')
  expect(
    screen.getByText(/Ellen’s Plan goal.*Branch & Blade Song/)
  ).toBeTruthy()
  act(() => agent.focus())
  fireEvent.keyDown(agent, { key: 'a' })
  expect(document.activeElement).toBe(agent)
  expect(profile('Grace')).toBeNull()
  expect(profile('Ellen')).toBeNull()
  expect(profile('Anby')).toBeTruthy()
  const previous = () =>
    fireEvent.click(screen.getByRole('button', { name: 'Browser back' }))
  previous()
  await screen.findByRole('region', { name: 'Ellen' })
  fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }))
  expect(screen.queryByText(/Ellen’s Plan goal/)).toBeNull()
  expect(screen.getByRole('combobox', { name: 'Disc set' }).textContent).toBe(
    'All'
  )
  previous()
  await screen.findByText(/Ellen’s Plan goal/)
  previous()
  await screen.findByRole(
    'region',
    { name: 'Optional disc hunting' },
    { timeout: 5000 }
  )
  expect(db.discFarming.get()).toEqual(preferences)
  expect(order()).toEqual(priority)
})

it('groups only actionable disc profiles by verified pair and removes stale or met needs', async () => {
  const { db, hunts } = await openHunts()
  expect(
    hunts()
      .getAllByRole('heading')
      .map((node) => node.textContent)
  ).toEqual([
    'Branch & Blade Song + Astral Voice',
    'Swing Jazz + Chaotic Metal',
  ])
  // Each pair only names its Agents. The goals above describe the discs.
  const agents = () =>
    hunts()
      .getAllByRole('link')
      .map((a) => a.textContent)
  expect(agents()).toEqual(['Anby', 'Ellen', 'Billy'])
  expect(hunts().getByText(/Routine Cleanup · ZZZ/)).toBeTruthy()
  fireEvent.click(screen.getByRole('link', { name: 'View plan for Billy' }))
  await screen.findByRole('button', { name: 'Move Billy’s goal' })
  for (let i = 0; i < 2; i++) {
    fireEvent.click(screen.getByRole('button', { name: 'Move Billy’s goal' }))
    fireEvent.click(
      screen.getByRole('menuitem', { name: 'Move Billy’s goal up' })
    )
  }
  back()
  await screen.findByRole('heading', {
    name: 'Branch & Blade Song + Astral Voice',
  })
  expect(hunts().getAllByRole('heading')[0].textContent).toBe(
    'Swing Jazz + Chaotic Metal'
  )
  act(() => {
    db.accountData.receive({ version: 1, gameVersion: '3.5' })
  })
  expect(hunts().queryByRole('heading')).toBeNull()
  expect(agents()).toEqual(['Billy', 'Anby', 'Ellen'])
  act(() => {
    db.accountData.receive({ version: 1, gameVersion: '3.4' })
    db.optimizationGoals.archive('Billy')
    addDisc(db, '4', {
      setKey: 'BranchBladeSong',
      location: 'Ellen',
      mainStatKey: 'atk_',
      level: 15,
    })
  })
  expect(
    screen.queryByRole('heading', { name: 'Swing Jazz + Chaotic Metal' })
  ).toBeNull()
  await screen.findByText('Reached')
  await screen.findByRole(
    'heading',
    { name: 'Branch & Blade Song + Astral Voice' },
    { timeout: 5000 }
  )
  expect(agents()).toEqual(['Anby'])
})

it('shares Battery and remaining claims in goal order while Plan keeps its stock order', async () => {
  const app = await testApp()
  vi.stubGlobal('Worker', SolverWorker)
  const now = new Date(2026, 8, 10, 23).getTime() / 1000
  vi.setSystemTime(now * 1000)
  const { database: db } = setupAnby({})
  db.enableFormulaValidation(validation)
  for (const agent of ['Anby', 'Ellen'] as const) {
    db.chars.getOrCreate(agent)
    db.chars.set(agent, untrained)
    db.teams.getOrCreate(agent)
    const ref = {
      sheet: agent,
      name:
        agent === 'Anby'
          ? 'BasicAttackTurboVolt_0'
          : 'BasicAttackSawTeethTrimming_0',
      dim: 'standardDmg',
    } as const
    db.teams.setTargetHit(agent, ref)
    db.chars.set(agent, { level: 60, promotion: 5, core: 5, basic: 10 })
    const minimum = (await calculateAgent(db, agent))!.value!
    db.plans.put({ ...db.chars.get(agent)!, agent, core: 6 })
    db.chars.set(agent, { basic: 9 })
    db.optimizationGoals.put({ ...hitGoalSetup(db, agent, ref), minimum })
  }
  // 80 now + 10 by midnight. Either skill alone takes 120 at the lowest drops.
  const battery = { id: 501, count: 80, recoveredAt: now }
  // Only the first plan can pay for its skill and Core Skill. ZZZ 3.4
  // upgradeCosts_gen.json, skill 9 → 10 and core 5 → 6.
  const denny = { id: 10, count: 290_000 }
  const reserve = { id: 502, count: 1 }
  db.accountData.set({ updatedAt: now, items: [battery, denny, reserve] })
  render(app(db, pages))
  await waitFor(
    () =>
      expect(
        screen.getAllByRole('link', { name: /Farm materials.*Basic Attack/ })
      ).toHaveLength(2),
    { timeout: 5000 }
  )
  fireEvent.click(screen.getByRole('checkbox', { name: 'Fight 2' }))
  expect(daily().textContent).toContain('80 Battery today')
  expect(daily().textContent).toContain('1 fight')
  expect(daily().textContent).not.toContain('Ellen')
  fireEvent.click(screen.getByRole('link', { name: /View plan for Ellen/ }))
  fireEvent.click(
    await screen.findByRole('button', { name: 'Move Ellen’s goal' })
  )
  fireEvent.click(
    screen.getByRole('menuitem', { name: 'Move Ellen’s goal up' })
  )
  back()
  await screen.findByRole('link', { name: /Agent Skill.*Ellen/ })
  await screen.findByText(/Up to 90 Battery Charge/)
  expect(spend()).toBe(80)
  expect(within(daily()).getAllByRole('listitem')).toHaveLength(2)
  expect(daily().textContent).toContain('Agent Skill · Ellen')
  expect(daily().textContent).toContain('Notorious Hunt · Ellen')
  expect(daily().textContent).not.toContain('Anby')
  // Anby's plan already reserved the Dennies. The extra charge goes to
  // Ellen's remaining cost before the next goal, with no new hunt claims.
  const include = screen.getByRole('spinbutton', {
    name: 'Ether Batteries to include',
  })
  fireEvent.change(include, { target: { value: '1' } })
  expect(spend()).toBe(140)
  expect(daily().textContent).toContain(
    'Basic Material · Ellen20 Battery today'
  )
  expect(daily().textContent).not.toContain('Anby')
  expect(daily().textContent).toContain('1 fight')
  fireEvent.change(include, { target: { value: '0' } })
  expect(spend()).toBe(80)
  expect(daily().textContent).not.toContain('Basic Material · Ellen')
  fireEvent.click(
    within(daily()).getByRole('link', { name: /Agent Skill.*Ellen/ })
  )
  const table = await screen.findByRole('table', {
    name: 'Materials for Ellen',
  })
  const row = within(table).getByRole('row', { name: /Denny/ })
  expect(
    within(row)
      .getAllByRole('cell')
      .map((cell) => cell.textContent)
  ).toEqual(['Denny', '290,000', '0', '290,000'])
  back()
  // Ellen's chips arrive. Her plan still lacks Dennies, already reserved for Anby.
  act(() => {
    db.accountData.set({ items: [battery, denny, { id: 100132, count: 10 }] })
  })
  await screen.findByRole('link', { name: /Basic Material.*Ellen/ })
  expect(daily().textContent).toContain('290,000 needed')
  expect(daily().textContent).not.toContain('Freeze Chip')
  // Once Ellen reaches the goal, the independent Core Skill plan stays
  // active, but no longer takes priority over Anby's unfinished goal.
  act(() => {
    db.chars.set('Ellen', { basic: 10 })
  })
  await screen.findByText('Reached')
  expect(daily().textContent).toContain('Agent Skill · Anby')
  expect(daily().textContent).not.toContain('Ellen')
})

it('separates estimates and unpriced needs from scheduled spend as stock arrives', async () => {
  const app = await testApp()
  const { database: db } = setupAnby({})
  db.chars.set('Anby', { level: 60, promotion: 5, basic: 11 })
  db.plans.put({ ...db.chars.get('Anby')!, agent: 'Anby', basic: 12 })
  render(app(db, pages))
  const facts = screen.getByLabelText('What to do next')
  await within(facts).findByText(/Battery Charge unknown/)
  expect(facts.textContent).toContain('Inventory unknown')
  expect(facts.textContent).toMatch(
    /No verified Battery cost.*Hamster Cage Pass/
  )
  // Anby's last Basic Attack step, HakushinData c89ce79 (costs.test.ts).
  const stock = [
    { id: 10, count: 135_000 },
    { id: 100133, count: 15 },
  ]
  act(() => {
    db.accountData.set({ items: stock })
  })
  expect(facts.textContent).toMatch(
    /No verified Battery cost.*Hamster Cage Pass/
  )
  expect(facts.textContent).not.toContain('Inventory unknown')
  expect(facts.textContent).not.toContain('everything')
  act(() => {
    db.accountData.set({ items: [...stock, { id: 100941, count: 1 }] })
  })
  expect(facts.textContent).toContain('everything for your plans')
  expect(facts.textContent).not.toContain('No verified Battery cost')
})

it('shows the spend for each material and links both plans sharing the last two claims', async () => {
  const app = await testApp()
  const now = new Date(2026, 8, 10, 23).getTime() / 1000
  vi.setSystemTime(now * 1000)
  const { database: db } = setupAnby({})
  for (const agent of ['Anby', 'Ellen'] as const) {
    db.chars.getOrCreate(agent)
    db.chars.set(agent, { level: 60, promotion: 5, basic: 9, core: 5 })
    db.plans.put({ ...db.chars.get(agent)!, agent, basic: 10, core: 6 })
  }
  // Both need Ferocious Grip and the same Expert drops (upgradeCosts_gen.json).
  // Cover the Expert drops and all but one of the first plan's boss materials.
  db.accountData.set({
    updatedAt: now,
    items: [
      { id: 501, count: 180, recoveredAt: now },
      { id: 10, count: 1_000_000 },
      { id: 110001, count: 3 },
      { id: 110501, count: 60 },
    ],
  })
  render(app(db, pages))
  fireEvent.click(await screen.findByRole('checkbox', { name: 'Fight 1' }))
  expect(spend()).toBe(180)
  const list = within(daily())
  expect(list.getAllByRole('listitem')).toHaveLength(3)
  expect(list.getByText('120 Battery')).toBeTruthy()
  expect(list.getByText(/60 Battery today/)).toBeTruthy()
  expect(list.getByText('2 fights')).toBeTruthy()
  // With some chips and Expert drops in stock, all five tasks fit.
  act(() => {
    db.accountData.set({
      items: [
        { id: 501, count: 180, recoveredAt: now },
        { id: 10, count: 570_000 },
        { id: 110001, count: 3 },
        { id: 110501, count: 55 },
        { id: 100132, count: 9 },
        { id: 100133, count: 9 },
      ],
    })
  })
  // A long list starts with the first tasks.
  expect(list.getAllByRole('listitem')).toHaveLength(2)
  fireEvent.click(screen.getByRole('button', { name: 'Show 3 more' }))
  expect(spend()).toBe(100)
  expect(list.getAllByRole('listitem')).toHaveLength(5)
  fireEvent.click(list.getByRole('link', { name: 'Notorious Hunt · Ellen' }))
  expect(
    await screen.findByRole('table', { name: 'Materials for Ellen' })
  ).toBeTruthy()
})

it('distinguishes untracked, partial and exhausted weekly claims for a planned Core Skill', async () => {
  const app = await testApp()
  vi.stubGlobal('Worker', SolverWorker)
  const { database: db } = setupAnby({})
  db.enableFormulaValidation(validation)
  const ref = { sheet: 'stat', name: 'atk', dim: 'final' } as const
  db.teams.setTargetHit('Anby', ref)
  db.chars.set('Anby', { level: 60, promotion: 5, core: 6 })
  const minimum = (await calculateAgent(db, 'Anby'))!.value!
  db.plans.put({ ...db.chars.get('Anby')!, agent: 'Anby' })
  db.chars.set('Anby', { core: 5 })
  expect((await calculateAgent(db, 'Anby'))!.value).toBeLessThan(minimum)
  db.optimizationGoals.put({ ...hitGoalSetup(db, 'Anby', ref), minimum })
  // Same Core Skill requirements as the shared claims case above.
  db.accountData.set({
    items: [
      { id: 10, count: 1_000_000 },
      { id: 110501, count: 60 },
    ],
  })
  render(app(db, pages))
  const goal = within(
    await screen.findByRole('region', { name: 'Optimization goal for Anby' })
  )
  expect(await goal.findByText(/Weekly claims untracked/)).toBeTruthy()
  fireEvent.click(screen.getByRole('checkbox', { name: 'Fight 2' }))
  expect(goal.getByText(/1 of 4 claims available this week/)).toBeTruthy()
  fireEvent.click(screen.getByRole('checkbox', { name: 'Fight 3' }))
  expect(goal.queryByText(/Farm materials/)).toBeNull()
  fireEvent.click(
    goal.getByRole('link', { name: /Wait for weekly reset.*Core Skill/ })
  )
  expect(
    await screen.findByText(/0 of 4 claims available this week/)
  ).toBeTruthy()
})

it('opens an unverified Home hunt without re-enabling an opted-out goal', async () => {
  const { db, hunts } = await openHunts()
  act(() => {
    db.accountData.receive({ version: 1, gameVersion: '3.5' })
    db.discFarming.set({ manual: ['Billy', 'Anby'], ignoredGoals: ['Ellen'] })
  })
  const preferences = db.discFarming.get()
  fireEvent.click(
    hunts().getByRole('link', { name: 'Open Watchlist for Ellen' })
  )
  expect(
    (await screen.findByText(/Ellen’s Plan goal.*Branch & Blade Song.*Slot 4/))
      .textContent
  ).toContain('ATK%')
  expect(screen.getByText(/Ellen’s goal isn’t watched/)).toBeTruthy()
  expect(
    screen.getByRole<HTMLInputElement>('checkbox', {
      name: 'Watch Ellen’s goal',
    }).checked
  ).toBe(false)
  expect(
    screen.queryByRole('checkbox', { name: /Include paired set/ })
  ).toBeNull()
  expect(db.discFarming.get()).toEqual(preferences)
})
