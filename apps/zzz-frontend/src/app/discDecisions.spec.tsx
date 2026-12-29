import { act, fireEvent, screen, within } from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import {
  createOptConfig,
  hitGoalSetup,
  initialOptConfig,
  type LiveSnapshot,
  ZzzDatabase,
} from '@zenless-companion/zzz/db'
import { loadLiveImportClient } from '@zenless-companion/zzz/db-ui'
import * as validation from '@zenless-companion/zzz/formula/validation'
import PageDiscs from '@zenless-companion/zzz/page-discs'
import PageHome from '@zenless-companion/zzz/page-home'
import { Route, Routes } from 'react-router-dom'
import page_home from '../../../../libs/zzz/localization/assets/locales/en/page_home.json'
import { i18n, renderPage } from './characterTestUtils'
import { addDisc } from './gearTestUtils'
import { login } from './liveImportFetcher'

function account(db: ZzzDatabase) {
  const translations = i18n.cloneInstance({ forkResourceStore: true })
  translations.addResourceBundle('en', 'page_home', page_home)
  translations.addResource('en', 'disc', 'queue.title', 'Discs to decide on')
  return renderPage(db, {
    route: '/',
    element: (
      <Routes>
        <Route path="/" element={<PageHome />} />
        <Route path="/discs" element={<PageDiscs />} />
      </Routes>
    ),
    width: 320,
    translations,
  })
}

// Synthetic copies matching Billy and Ellen in the ZZZ 3.4 in-game picks
// (libs/zzz/stats/src/recommendedDiscs_gen.json).
function drop(db: ZzzDatabase) {
  return addDisc(db, '4', {
    setKey: 'WoodpeckerElectro',
    mainStatKey: 'crit_dmg_',
    substats: [
      { key: 'atk_', upgrades: 1 },
      { key: 'def_', upgrades: 1 },
      { key: 'crit_', upgrades: 1 },
    ],
  })
}

it('counts arriving copies once across watches and hides the idle Account summary', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  db.discFarming.set({ manual: ['Billy', 'Ellen'] })
  account(db)
  expect(screen.queryByText('Discs to decide on')).toBeNull()
  const ids: string[] = []
  act(() => {
    ids.push(drop(db), drop(db))
  })
  const summary = await screen.findByRole('region', {
    name: 'Discs to decide on',
  })
  const queue = within(summary)
  expect(queue.getByRole('link', { name: '2 to assess' })).toBeTruthy()
  expect(
    queue.getAllByRole('link', {
      name: /Woodpecker Electro.*Slot 4.*Rank S.*Level 0.*Copy.*Billy.*Future potential/,
    })
  ).toHaveLength(2)
  expect(summary.textContent).toContain('set and main stat')
  expect(summary.textContent).not.toContain('to lock')
  act(() => db.discReviews.decide(ids[0], 'keep'))
  expect(queue.getByRole('link', { name: '1 to assess' })).toBeTruthy()
  act(() => db.discReviews.decide(ids[1], 'reviewed'))
  expect(screen.queryByText('Discs to decide on')).toBeNull()
  act(() => db.discReviews.undo(ids[1]))
  fireEvent.click(await screen.findByRole('link', { name: 'Open Farming' }))
  expect(await screen.findAllByRole('article')).toHaveLength(2)
})

it('opens one exact copy through decisions and rolls, and falls back on ID reuse', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  db.discFarming.set({ manual: ['Billy'] })
  const { router } = account(db)
  let id = ''
  act(() => {
    drop(db)
    id = drop(db)
  })
  const links = await screen.findAllByRole('link', {
    name: /Woodpecker Electro/,
  })
  const chosen = links[0]
  act(() => chosen.focus())
  expect(document.activeElement).toBe(chosen)
  fireEvent.click(chosen)
  const copy = await screen.findByRole('article', {
    name: /Woodpecker Electro/,
  })
  expect(screen.getAllByRole('article')).toHaveLength(1)
  fireEvent.click(within(copy).getByRole('button', { name: 'Keep' }))
  expect(within(copy).getByRole('button', { name: 'Undo' })).toBeTruthy()
  act(() => {
    db.discs.set(id, {
      level: 3,
      substats: [...db.discs.get(id)!.substats, { key: 'pen', upgrades: 1 }],
    })
  })
  expect(copy.textContent).toContain('Upgraded')
  expect(copy.textContent).toContain('Level 3')
  await act(() => router.navigate(-1))
  act(() => {
    db.discs.remove(id)
    expect(drop(db)).toBe(id)
  })
  await act(() => router.navigate(1))
  expect(
    await screen.findByText(/This copy is no longer available/)
  ).toBeTruthy()
  expect(screen.getAllByRole('article')).toHaveLength(2)
})

it('opens the current leveling queue and follows a decision, undo and enhancement', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.discFarming.set({ manual: ['Billy', 'Ellen'] })
  db.chars.getOrCreate('Ellen')
  db.teams.getOrCreate('Ellen')
  db.teams.setTargetHit('Ellen', { sheet: 'stat', name: 'atk', dim: 'final' })
  addDisc(db, '2', { location: 'Ellen' })
  const { router } = account(db)
  let id = ''
  act(() => {
    id = drop(db)
    // Finished profile matches with no ATK rolls, outside the leveling queue.
    for (let i = 0; i < 3; i++)
      addDisc(db, '1', {
        setKey: 'HormonePunk',
        level: 15,
        substats: [
          { key: 'crit_', upgrades: 2 },
          { key: 'crit_dmg_', upgrades: 2 },
          { key: 'pen', upgrades: 2 },
          { key: 'def_', upgrades: 2 },
        ],
      })
  })
  const leveling = await screen.findByRole('link', {
    name: '1 leveling decision',
  })
  const summary = screen.getByRole('region', { name: 'Discs to decide on' })
  expect(within(summary).getAllByRole('listitem')).toHaveLength(3)
  expect(within(summary).getAllByRole('listitem')[0].textContent).toMatch(
    /Woodpecker Electro.*Ellen/
  )
  expect(
    within(summary).getByRole('link', { name: '3 to assess' })
  ).toBeTruthy()
  fireEvent.click(leveling)
  const filter = await screen.findByRole('combobox', { name: 'Show discs' })
  expect(filter.textContent).toContain('Leveling decisions')
  const row = await screen.findByRole('article')
  expect(row.textContent).toContain('Woodpecker Electro')
  fireEvent.click(within(row).getByRole('button', { name: 'Try leveling' }))
  expect(screen.queryByRole('article')).toBeNull()
  act(() => db.discReviews.undo(id))
  expect(await screen.findByRole('article')).toBeTruthy()
  await act(() => router.navigate(-1))
  act(() => {
    db.discReviews.decide(id, 'reviewed')
  })
  expect(screen.queryByRole('link', { name: '1 leveling decision' })).toBeNull()
  act(() => {
    db.discs.set(id, {
      level: 3,
      substats: [...db.discs.get(id)!.substats, { key: 'pen', upgrades: 1 }],
    })
  })
  expect(
    await screen.findByRole('link', { name: '1 leveling decision' })
  ).toBeTruthy()
  expect(
    screen.getByRole('link', { name: /Woodpecker Electro.*Level 3/ })
  ).toBeTruthy()
})

it('explains an incomplete check without recommending a lock or leveling', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  db.discFarming.set({ manual: ['Billy'] })
  account(db)
  act(() => {
    addDisc(db, '1')
  })
  const summary = await screen.findByRole('region', {
    name: 'Discs to decide on',
  })
  expect(summary.textContent).toContain('1 to assess')
  expect(summary.textContent).toContain('Profile checks incomplete')
  expect(summary.textContent).toContain('Equip a disc to compare substats.')
  expect(summary.textContent).not.toMatch(/to lock|leveling decision/)
  fireEvent.click(within(summary).getByRole('link', { name: '1 to assess' }))
  expect((await screen.findByRole('article')).textContent).toContain(
    'Profile checks incomplete'
  )
})

it('keeps the focused copy reachable while new drops change the short list', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  db.discFarming.set({ manual: ['Billy'] })
  account(db)
  act(() => {
    drop(db)
  })
  const chosen = await screen.findByRole('link', { name: /Woodpecker Electro/ })
  act(() => chosen.focus())
  act(() => {
    for (let i = 0; i < 3; i++) drop(db)
  })
  expect(document.activeElement).toBe(chosen)
  expect(
    screen.getAllByRole('link', { name: /Woodpecker Electro/ })
  ).toHaveLength(3)
  fireEvent.click(chosen)
  expect((await screen.findByRole('article')).textContent).toContain('Copy 0')
})

it('separates a pending Swap check from a lock, and keeps leveling on game confirmation', async () => {
  await loadLiveImportClient()
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  // Live Import v1 example 01. The spare adds ATK% in an empty slot.
  const baseline = login.at(-1) as LiveSnapshot
  const review = db.liveImport.preview(baseline, 'auto')
  if (typeof review === 'string') throw Error(review)
  expect(db.liveImport.apply(baseline, review)).toBe('applied')
  db.discFarming.set({ manual: ['Anby'] })
  createOptConfig(db, 'Anby')
  const config = db.teams.get('Anby')!.teammates[0].optConfigId!
  db.optConfigs.set(config, { ...initialOptConfig(), allowRainbow: true })
  db.teams.setTargetHit('Anby', { sheet: 'stat', name: 'atk', dim: 'final' })
  account(db)
  const copy = {
    ...baseline.discs.find((item) => item.id === 'disc:103')!,
    id: 'disc:201',
  }
  function report(seq: number, lock?: boolean) {
    act(() => {
      expect(
        db.liveImport.apply({
          ...baseline,
          seq,
          discs: [...baseline.discs, { ...copy, lock }],
        })
      ).toBe('applied')
    })
  }
  report(2)
  expect(await screen.findByRole('link', { name: '1 to lock' })).toBeTruthy()
  expect(
    screen.getByRole('link', { name: /Anby.*Lock.*This Swap improves/ })
  ).toBeTruthy()
  act(() => {
    db.optConfigs.set(config, { allowRainbow: false })
  })
  expect(screen.queryByRole('link', { name: '1 to lock' })).toBeNull()
  expect(screen.getByText('Checking this Swap…')).toBeTruthy()
  act(() => {
    db.optConfigs.set(config, { allowRainbow: true })
  })
  expect(await screen.findByRole('link', { name: '1 to lock' })).toBeTruthy()
  report(3, true)
  expect(screen.queryByRole('link', { name: '1 to lock' })).toBeNull()
  // A later snapshot omits the mark. The earlier report is all we know.
  report(4)
  expect(
    await screen.findByRole('link', { name: /Last reported as locked/ })
  ).toBeTruthy()
  const leveling = screen.getByRole('link', { name: '1 leveling decision' })
  fireEvent.click(leveling)
  expect(await screen.findByText(/Last reported as locked.*Anby/)).toBeTruthy()
})

it('shows a pending copy on Account for a Plan goal alone, until the player opts out', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.chars.getOrCreate('Billy')
  db.optimizationGoals.put({
    ...hitGoalSetup(db, 'Billy', { sheet: 'stat', name: 'pen', dim: 'final' }),
    minimum: 1,
  })
  account(db)
  act(() => {
    drop(db)
  })
  expect(
    await screen.findByRole('link', {
      name: /Woodpecker Electro.*Billy.*Future potential/,
    })
  ).toBeTruthy()
  act(() => {
    db.discFarming.set({ ignoredGoals: ['Billy'] })
  })
  expect(screen.queryByText('Discs to decide on')).toBeNull()
})
