import { act, fireEvent, screen, within } from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import {
  goalSetup,
  hitGoalSetup,
  initialOptConfig,
  type OptimizationGoal,
  ZzzDatabase,
} from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import PageDiscs from '@zenless-companion/zzz/page-discs'
import { getRecommendedDiscs } from '@zenless-companion/zzz/stats/recommended-discs'
import { vi } from 'vitest'
import { i18n, renderPage } from './characterTestUtils'
import { addDisc, expandUnmatchedDiscs } from './gearTestUtils'

/** The row in Review while the guide stays the current view. */
function reviewed() {
  fireEvent.click(screen.getByRole('link', { name: /^Disc Review/ }))
  const text = screen.getByRole('article').textContent
  fireEvent.click(screen.getByRole('link', { name: 'Watchlist' }))
  return text
}

function goal(
  db: ZzzDatabase,
  agent: OptimizationGoal['agent']
): OptimizationGoal {
  return {
    ...hitGoalSetup(db, agent, { sheet: 'stat', name: 'pen', dim: 'final' }),
    filters: { ...initialOptConfig(), allowRainbow: true },
    minimum: 1,
  }
}

it('follows Plan priority once per Agent and restores automatic watches independently of manual watches', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.optimizationGoals.put(goal(db, 'Billy'))
  db.optimizationGoals.put(goal(db, 'Ellen'))
  const translations = i18n.cloneInstance({ forkResourceStore: true })
  translations.addResource(
    'en',
    'disc',
    'goalWatch.toggle',
    'Include {{name}} from Plan'
  )
  renderPage(db, {
    route: '/discs?view=farming',
    element: <PageDiscs />,
    translations,
  })
  const toggle = () =>
    screen.getByRole<HTMLInputElement>('checkbox', {
      name: 'Include Ellen from Plan',
    })
  await screen.findByRole('region', { name: 'Billy' })
  expect(toggle().checked).toBe(true)
  act(() => {
    // Shared in-game recommendations, see discAdvice.spec.tsx.
    addDisc(db, '4', {
      setKey: 'WoodpeckerElectro',
      mainStatKey: 'crit_dmg_',
      substats: [
        { key: 'atk_', upgrades: 1 },
        { key: 'def_', upgrades: 1 },
        { key: 'crit_', upgrades: 1 },
      ],
    })
  })
  fireEvent.click(screen.getByRole('link', { name: 'Disc Review · 1' }))
  expect((await screen.findByRole('article')).textContent).toMatch(
    /Future potential.*Billy.*Also fits Ellen/
  )
  fireEvent.click(screen.getByRole('link', { name: 'Watchlist' }))
  act(() => {
    db.optimizationGoals.move('Ellen', 0)
  })
  expect(reviewed()).toMatch(/Future potential.*Ellen.*Also fits Billy/)
  fireEvent.click(toggle())
  expect(reviewed()).not.toContain('Ellen')
  expect(screen.queryByRole('region', { name: 'Ellen' })).toBeNull()
  act(() => {
    db.optimizationGoals.archive('Ellen')
  })
  act(() => {
    db.optimizationGoals.restore(db.optimizationGoals.get().archived[0])
  })
  expect(toggle().checked).toBe(false)
  fireEvent.click(toggle())
  fireEvent.click(
    screen.getByRole('button', { name: 'Also watch manually · Ellen' })
  )
  expect(screen.getAllByRole('region', { name: 'Ellen' })).toHaveLength(1)
  expect(reviewed()).not.toContain('Also fits Ellen')
  act(() => {
    db.optimizationGoals.archive('Ellen')
  })
  expect(reviewed()).toMatch(/Future potential.*Ellen.*Also fits Billy/)
  act(() => {
    db.optimizationGoals.restore(db.optimizationGoals.get().archived[0])
  })
  fireEvent.click(toggle())
  expect(reviewed()).toMatch(/Future potential.*Ellen.*Also fits Billy/)
  expect(db.discFarming.get().manual).toEqual(['Ellen'])
})

it('lists the sets in the Plan filters once and adds only the other recommendations', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  const saved = goal(db, 'Ellen')
  const filter = (setFilter4: typeof saved.filters.setFilter4) =>
    db.optimizationGoals.put({
      ...saved,
      filters: { ...saved.filters, setFilter4 },
    })
  filter(['PolarMetal', 'AstralVoice'])
  renderPage(db, { route: '/discs?view=farming', element: <PageDiscs /> })
  const profile = await screen.findByRole('region', { name: 'Ellen' })
  // Ellen’s game recommendations are verified in discFarming.spec.tsx.
  expect(profile.textContent).toMatch(
    /Plan set filters.*Polar Metal.*Astral Voice.*Other recommended sets.*Woodpecker Electro/
  )
  expect(within(profile).getAllByText(/Polar Metal/)).toHaveLength(1)
  act(() => {
    filter(['AstralVoice', ...getRecommendedDiscs('Ellen').sets])
  })
  expect(profile.textContent).toContain('Woodpecker Electro')
  expect(profile.textContent).not.toContain('Other recommended sets')
})

it('separates a reached minimum from improvement and drops a late result when the goal changes', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.chars.getOrCreate('Ellen')
  const equipped = addDisc(db, '1', { location: 'Ellen' })
  const saved = goal(db, 'Ellen')
  db.optimizationGoals.put(saved)
  db.discFarming.set({ manual: ['Ellen'] })
  const translations = i18n.cloneInstance({ forkResourceStore: true })
  translations.addResource(
    'en',
    'disc',
    'goalWatch.chance',
    'Goal odds {{chance}}'
  )
  renderPage(db, {
    route: '/discs?view=review',
    element: <PageDiscs />,
    translations,
  })
  await screen.findByText(/No discs to review/)
  act(() => {
    // Same one-roll fixture as discAdvice.spec.tsx, with a threshold below today's PEN.
    addDisc(db, '1', {
      level: 12,
      substats: [
        { key: 'atk', upgrades: 2 },
        { key: 'atk_', upgrades: 2 },
        { key: 'pen', upgrades: 1 },
        { key: 'crit_', upgrades: 3 },
      ],
    })
  })
  expandUnmatchedDiscs()
  const row = screen.getByRole('article')
  await within(row).findByText(/Equipped .*Swap now/)
  expect(row.textContent).toMatch(
    /25% chance to beat equipped gear.*Goal odds 100%/
  )
  expect(row.textContent).not.toContain('Lock')
  expect(row.textContent).toContain('current level falls outside')
  act(() => {
    db.optimizationGoals.put({
      ...saved,
      filters: { ...saved.filters, levelLow: 0, levelHigh: 12 },
    })
  })
  await within(row).findByText(/maximum level falls outside/)
  expect(within(row).queryByText(/chance to beat equipped gear/)).toBeNull()
  expect(row.textContent).toContain('Goal odds 0%')
  expect(row.textContent).not.toContain('current level falls outside')
  // A finished miss is in a separate group from the initial pending check.
  expandUnmatchedDiscs()
  const details = within(row).getByRole('button', {
    name: /^Details & Optimize · /,
  })
  act(() => details.focus())
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  try {
    act(() => {
      db.optimizationGoals.put({ ...saved, minimum: 1e6 })
    })
    expect(row.textContent).not.toContain('Goal odds 100%')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    expect(row.textContent).toContain('Checking this Swap')
    act(() => {
      db.optimizationGoals.put({
        ...saved,
        filters: {
          ...saved.filters,
          statFilters: [
            {
              tag: { q: 'pen', qt: 'final' },
              value: 0,
              isMax: true,
              disabled: false,
            },
          ],
        },
      })
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
  } finally {
    vi.useRealTimers()
  }
  expect(row.textContent).toMatch(
    /Final PEN at most 0.*No maximum-level outcome.*Goal odds 0%/
  )
  expect(document.activeElement).toBe(details)
  act(() => {
    db.optimizationGoals.put(saved)
  })
  await within(row).findByText(/Goal odds 100%/)
  expect(screen.getAllByRole('article')).toHaveLength(1)
  expect(db.chars.get('Ellen')!.equippedDiscs['1']).toBe(equipped)
  expect(db.optimizationGoals.get().goals[0].history).toBeUndefined()
})

it('varies only the Geared Agent in a saved teammate fight, using fourth-stat odds at the planned level', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  // Same saved support condition and Target as goalProjection.spec.tsx and
  // solver/src/supportForDealerTestUtils.ts. Keep the equipped build below the cap.
  db.chars.getOrCreate('Ellen')
  db.chars.getOrCreate('Soukaku')
  db.chars.set('Soukaku', { level: 20, core: 0, promotion: 1 })
  db.teams.getOrCreate('Ellen')
  db.teams.setTeammate('Ellen', 'Soukaku', 0)
  db.teams.setConditional('Ellen', 'Soukaku', 'flyTheFlag', 'Soukaku', null, 1)
  db.teams.setTargetHit('Ellen', { sheet: 'stat', name: 'atk', dim: 'final' })
  db.teams.getOrCreate('Soukaku')
  db.teams.setTargetHit('Soukaku', { sheet: 'stat', name: 'pen', dim: 'final' })
  addDisc(db, '1', { location: 'Soukaku' })
  db.plans.put({
    ...db.chars.get('Soukaku')!,
    agent: 'Soukaku',
    level: 40,
    promotion: 3,
  })
  db.optimizationGoals.put({
    ...goalSetup(db, 'Soukaku', 'Ellen'),
    filters: {
      ...initialOptConfig(),
      allowRainbow: true,
      useEquipped: true,
      levelLow: 0,
    },
    minimum: 1,
  })
  db.teams.setTargetHits('Ellen', [])
  const translations = i18n.cloneInstance({ forkResourceStore: true })
  translations.addResource(
    'en',
    'disc',
    'goalWatch.owner',
    'Gear for {{owner}}'
  )
  renderPage(db, {
    route: '/discs?view=farming',
    element: <PageDiscs />,
    translations,
  })
  const profile = await screen.findByRole('region', { name: 'Soukaku' })
  expect(
    within(profile).getByRole('link', {
      name: 'Plan goal · Gear for Ellen · Soukaku',
    })
  ).toBeTruthy()
  expect(profile.textContent).toContain('Level 20 → 40')
  await within(profile).findByText(
    (_, element) =>
      element?.tagName === 'P' && !!element.textContent?.includes('ATK, ATK%')
  )
  expect(profile.textContent).not.toContain('PEN')
  fireEvent.click(screen.getByRole('link', { name: 'Disc Review' }))
  await screen.findByText(/No discs to review/)
  let copy = ''
  act(() => {
    copy = addDisc(db, '2', {
      substats: [
        { key: 'atk_', upgrades: 1 },
        { key: 'crit_', upgrades: 1 },
        { key: 'pen', upgrades: 1 },
      ],
    })
  })
  const row = screen.getByRole('article')
  await within(row).findByText(/Same chance with any fourth substat/)
  expect(row.textContent).toMatch(/Consider.*Soukaku/)
  expect(row.textContent).toContain('100% chance to reach the minimum')
  expect(row.textContent).toContain(
    '100% upgrade chance at max level · Fills an empty slot'
  )
  act(() => {
    db.discs.set(copy, { location: 'Ellen' })
  })
  await within(row).findByText(/Search excludes this wearer/)
  expect(row.textContent).not.toContain('Fills an empty slot')
  act(() => {
    db.chars.getOrCreate('Billy')
    db.discs.set(copy, { location: 'Billy' })
  })
  await within(row).findByText(/Fills an empty slot/)
  act(() => {
    db.charMeta.set('Billy', { keepGear: true })
  })
  await within(row).findByText(/Search excludes this wearer/)
  act(() => {
    db.discs.set(copy, { location: '' })
    db.chars.remove('Ellen')
  })
  await within(row).findByText(/Missing squad member/)
  expect(row.textContent).not.toContain('Checking this Swap')
  fireEvent.click(screen.getByRole('link', { name: 'Watchlist' }))
  expect(
    screen.getByRole('region', { name: 'Soukaku' }).textContent
  ).not.toContain('Equip a disc')
  expect(db.chars.get('Soukaku')!.level).toBe(20)
  expect(db.discFarming.get().manual).toEqual([])
})

it('opens a localized hunt directly and checks a different set and slot against the current goal', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.chars.getOrCreate('Anby')
  addDisc(db, '1', { location: 'Anby' })
  const saved = goal(db, 'Anby')
  db.optimizationGoals.put(saved)
  const translations = i18n.cloneInstance({ forkResourceStore: true })
  translations.addResource('en', 'disc', 'farming.filters', 'Filter the guide')
  translations.addResource(
    'en',
    'disc',
    'farming.example',
    'Plan example for {{name}} · {{set}}'
  )
  // Older Plan links used the quest ID from db-ui/src/discLocations.ts.
  const { router } = renderPage(db, {
    route:
      '/discs?view=farming&hunt=Anby&example=AstralVoice.4.atk_&stage=12251008&agent=Anby',
    element: <PageDiscs />,
    translations,
    width: 320,
  })
  fireEvent.click(
    await screen.findByRole('button', { name: /^Filter the guide · / })
  )
  const filter = await screen.findByRole('combobox', {
    name: 'Agent',
  })
  expect(filter.textContent).toBe('Anby')
  expect(screen.getByRole('combobox', { name: 'Disc set' }).textContent).toBe(
    'Astral Voice'
  )
  expect(
    screen.getByRole('checkbox', {
      name: 'Include paired set (Branch & Blade Song)',
      checked: true,
    })
  ).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Show guide' }))
  expect(screen.getByText('Plan example for Anby · Astral Voice')).toBeTruthy()
  expect(screen.getByRole('region', { name: 'Anby' })).toBeTruthy()
  act(() => {
    addDisc(db, '1', { setKey: 'BranchBladeSong', level: 15 })
  })
  fireEvent.click(screen.getByRole('link', { name: 'Disc Review · 1' }))
  fireEvent.click(
    await screen.findByRole('button', {
      name: /Incomplete checks|No current farming match/,
      expanded: false,
    })
  )
  const drop = within(await screen.findByRole('article'))
  await drop.findByText('Minimum 1 · This Swap meets the goal now.')
  act(() => {
    db.optimizationGoals.put({ ...saved, minimum: 500 })
  })
  await drop.findByText('Minimum 500')
  await act(() => router.navigate(-1))
  act(() => {
    db.optimizationGoals.stop('Anby')
  })
  expect(screen.getByText(/This Plan goal is no longer active/)).toBeTruthy()
  expect(screen.queryByText(/Plan example for/)).toBeNull()
})
