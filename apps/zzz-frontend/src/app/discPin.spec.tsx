import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import {
  createOptConfig,
  goalSetup,
  initialOptConfig,
  initialWengine,
  ZzzDatabase,
} from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import PageDiscs from '@zenless-companion/zzz/page-discs'
import PageHome from '@zenless-companion/zzz/page-home'
import { Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import { SolverWorker } from '../../../../tools/testing/SolverWorker'
import { i18n, renderPage } from './characterTestUtils'
import { addDisc, addSearchDiscs, expandUnmatchedDiscs } from './gearTestUtils'

async function expandDiscs() {
  await screen.findByRole('heading', { name: /^Disc Review ·/ })
  expandUnmatchedDiscs()
  const toggles = await screen.findAllByRole('button', {
    name: /^Details & Optimize · /,
    expanded: false,
  })
  for (const toggle of toggles) fireEvent.click(toggle)
}

function inventory() {
  vi.stubGlobal('Worker', SolverWorker)
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.discFarming.set({ manual: ['Anby'] })
  db.chars.getOrCreate('Anby')
  createOptConfig(db, 'Anby')
  const config = db.teams.get('Anby')!.teammates[0].optConfigId!
  db.optConfigs.set(config, { ...initialOptConfig(), useEquipped: true })
  db.teams.setTargetHit('Anby', { sheet: 'stat', name: 'pen', dim: 'final' })
  const discIds = addSearchDiscs(db, {
    1: 'Anby',
    2: 'Anby',
    3: 'Anby',
    4: 'Anby',
    5: 'Anby',
    6: 'Anby',
  })
  const wengineId = db.wengines.new({
    ...initialWengine('DemaraBatteryMarkII'),
    location: 'Anby',
  })
  db.optConfigs.newOrSetGeneratedBuildList(config, {
    buildDate: 1,
    builds: [{ discIds, wengineId, value: 42 }],
  })
  // This copy breaks the four-piece set. Only Billy's disc restores it.
  const twin = addDisc(db, '1', { setKey: 'BloodwingNocturne', level: 15 })
  const pin = addDisc(db, '1', { setKey: 'BloodwingNocturne', level: 15 })
  addDisc(db, '5', { setKey: 'AstralVoice', level: 15, location: 'Billy' })
  db.discReviews.select([twin, pin])
  return { db, pin, config }
}

it('opens Optimize for the chosen twin, shows the equipped Target and other swap, and returns to Review unchanged', async () => {
  const { db, pin } = inventory()
  const state = () => [
    db.chars.values,
    db.discs.values,
    db.wengines.values,
    db.generatedBuildList.values,
    db.optConfigs.values,
    db.teams.values,
  ]
  const before = structuredClone(state())
  expect(db.generatedBuildList.size).toBe(1)
  const translations = i18n.cloneInstance({ forkResourceStore: true })
  translations.addResource(
    'en',
    'disc',
    'pin.score',
    'Equipped {{current}} → pinned {{value}}'
  )
  const { router } = renderPage(db, {
    route: '/discs?view=review&filter=pending',
    element: <PageDiscs />,
    translations,
    width: 320,
  })
  await expandDiscs()
  const number = pin.replace(/^zzz_disc_/, '')
  const row = await screen.findByRole('article', {
    name: new RegExp(`Copy ${number}$`),
  })
  const open = await within(row).findByRole('button', {
    name: 'Try in Optimize · Anby',
  })
  act(() => open.focus())
  fireEvent.click(open)
  const dialog = await screen.findByRole('dialog', {
    name: 'Optimize for Anby',
  })
  await within(dialog).findByText(/Equipped .* → pinned /)
  expect(dialog.textContent).toContain(`Copy ${number}`)
  expect(dialog.textContent).toMatch(/PEN.*Disc 5From/)
  expect(within(dialog).getByRole('img', { name: 'Billy' })).toBeTruthy()
  fireEvent.click(
    within(dialog).getByRole('button', { name: 'Back to Disc Review' })
  )
  await waitFor(() => expect(document.activeElement).toBe(open))
  expect(router.state.location.search).toBe('?view=review&filter=pending')
  expect(state()).toEqual(before)
})

it('cancels the comparison and allows a fresh Search without saving results', async () => {
  const { db } = inventory()
  renderPage(db, { route: '/discs?view=review', element: <PageDiscs /> })
  const results = db.generatedBuildList.values
  await expandDiscs()
  const [open] = await screen.findAllByRole('button', {
    name: 'Try in Optimize · Anby',
  })
  fireEvent.click(open)
  const dialog = within(await screen.findByRole('dialog'))
  fireEvent.click(await dialog.findByRole('button', { name: 'Cancel Search' }))
  expect(dialog.getByText('Search canceled.')).toBeTruthy()
  fireEvent.click(dialog.getByRole('button', { name: 'Retry' }))
  await dialog.findByText(/With this copy/)
  expect(db.generatedBuildList.values).toEqual(results)
})

it('explains why a protected copy cannot be pinned, then refuses an identical replacement', async () => {
  const { db, pin } = inventory()
  db.chars.getOrCreate('Ellen')
  db.charMeta.set('Ellen', { keepGear: true })
  db.discs.set(pin, { location: 'Ellen' })
  const copy = db.discs.get(pin)!
  const row = db.discReviews.get().rows.find((row) => row.id === pin)!
  const key = db.discReviews.copyKey(row)
  renderPage(db, {
    route: `/discs?view=review&copy=${key}`,
    element: <PageDiscs />,
  })
  await expandDiscs()
  fireEvent.click(
    await screen.findByRole('button', { name: 'Try in Optimize · Anby' })
  )
  const dialog = within(await screen.findByRole('dialog'))
  await dialog.findByText(/Ellen is a Protected Agent/)
  act(() => {
    db.discs.remove(pin)
  })
  expect(dialog.getByText(/removed or replaced/)).toBeTruthy()
  act(() => {
    db.discs.set(pin, copy)
  })
  expect(db.discs.get(pin)).toEqual(copy)
  expect(dialog.getByText(/removed or replaced/)).toBeTruthy()
  expect(dialog.queryByText(/With this copy/)).toBeNull()
})

it('uses a teammate’s Plan Target and minimum, and withdraws a result if the goal changes', async () => {
  const { db } = inventory()
  db.chars.getOrCreate('Ellen')
  db.teams.getOrCreate('Ellen')
  db.teams.setTeammate('Ellen', 'Anby', 0)
  db.teams.setTargetHit('Ellen', { sheet: 'stat', name: 'atk', dim: 'final' })
  const goal = { ...goalSetup(db, 'Anby', 'Ellen'), minimum: 123 }
  db.optimizationGoals.put(goal)
  db.teams.setTargetHit('Ellen', { sheet: 'stat', name: 'def', dim: 'final' })
  renderPage(db, { route: '/discs?view=review', element: <PageDiscs /> })
  await expandDiscs()
  const [open] = await screen.findAllByRole('button', {
    name: 'Try in Optimize · Anby',
  })
  fireEvent.click(open)
  const dialog = await screen.findByRole('dialog')
  await within(dialog).findByText(/With this copy/)
  expect(dialog.textContent).toMatch(/Plan Target.*Ellen.*ATK.*Minimum 123/)
  act(() => {
    db.optimizationGoals.put({ ...goal, minimum: 456 })
  })
  expect(within(dialog).getByText(/watched setup changed/)).toBeTruthy()
  expect(within(dialog).queryByText(/With this copy/)).toBeNull()
})

it('limits automatic checks, explains the recovered set and lets a skipped twin retry after cancellation', async () => {
  const { db } = inventory()
  const companion = db.chars.get('Billy')!.equippedDiscs['5']
  db.generatedBuildList.saveBuild({
    agent: 'Billy',
    name: 'Reserve',
    gear: { discIds: db.chars.get('Billy')!.equippedDiscs, wengineId: '' },
  })
  const before = structuredClone([
    db.discs.values,
    db.generatedBuildList.values,
  ])
  const translations = i18n.cloneInstance({ forkResourceStore: true })
  translations.addResource(
    'en',
    'disc',
    'combinations.now',
    'With other gear {{value}}'
  )
  renderPage(db, {
    route: '/discs?view=review',
    element: <PageDiscs />,
    translations,
  })
  const limit = await screen.findByRole('combobox', {
    name: 'Automatic check limit',
  })
  fireEvent.change(limit, { target: { value: '1' } })
  expect(db.discFarming.get().combinationLimit).toBe(1)
  await expandDiscs()
  await screen.findByText(/With other gear/)
  const [first, second] = screen.getAllByRole('article')
  expect(first.textContent).toMatch(/Consider.*Anby.*restores.*Astral Voice/i)
  expect(first.textContent).toMatch(/Slot 5.*Billy.*Saved builds.*Reserve/)
  expect(second.textContent).not.toContain('With other gear')
  expect(second.textContent).not.toContain('No match')
  const check = within(second).getByRole('button', {
    name: 'Check combinations · Anby',
  })
  act(() => check.focus())
  fireEvent.click(check)
  fireEvent.click(
    await within(second).findByRole('button', { name: 'Cancel check · Anby' })
  )
  expect(second.textContent).toContain('Search canceled')
  expect(second.textContent).not.toContain('No match')
  fireEvent.click(
    within(second).getByRole('button', { name: 'Retry check · Anby' })
  )
  await within(second).findByText(/With other gear/)
  expect(document.activeElement).toBe(check)
  expect([db.discs.values, db.generatedBuildList.values]).toEqual(before)
  act(() => db.charMeta.set('Billy', { keepGear: true }))
  expect(screen.queryByText(/With other gear/)).toBeNull()
  await within(first).findByText(/No complete build/)
  expect(db.discs.get(companion)?.location).toBe('Billy')
})

it('names saved builds per piece only when the pieces belong to different ones', async () => {
  const { db, pin } = inventory()
  db.discFarming.set({ combinationLimit: 4 })
  // More PEN than the equipped slot 6, so the search changes two pieces.
  const better = addDisc(db, '6', {
    setKey: 'BloodwingNocturne',
    level: 15,
    substats: [{ key: 'pen', upgrades: 5 }],
  })
  const reserve = db.chars.get('Billy')!.equippedDiscs
  const save = (discIds: typeof reserve) => {
    db.generatedBuildList.saveBuild({
      agent: 'Billy',
      name: 'Reserve',
      gear: { discIds, wengineId: '' },
    })
  }
  save(reserve)
  renderPage(db, { route: '/discs?view=review', element: <PageDiscs /> })
  await expandDiscs()
  const row = await screen.findByRole('article', {
    name: new RegExp(`Copy ${pin.replace(/^zzz_disc_/, '')}$`),
  })
  await within(row).findByText(/With other gear now/)
  expect(within(row).getByText(/^Slot 5.*Reserve/)).toBeTruthy()
  expect(within(row).getByText(/^Slot 6/).textContent).not.toContain('Reserve')
  act(() => {
    save({ ...reserve, 6: better })
  })
  await within(row).findByText(/^Saved builds · Billy · Reserve$/)
  expect(within(row).getByText(/^Slot 5/).textContent).not.toContain('Reserve')
})

it('opens the same hypothetical combination in Optimize while keeping the current-level comparison available', async () => {
  const { db, pin } = inventory()
  db.discs.set(pin, { level: 12 })
  const copy = db.discReviews.copyKey(
    db.discReviews.get().rows.find((row) => row.id === pin)!
  )
  renderPage(db, {
    route: `/discs?view=review&copy=${copy}`,
    element: <PageDiscs />,
  })
  await expandDiscs()
  const row = within(await screen.findByRole('article'))
  await row.findByText(/Hypothetical maximum level/)
  expect(row.queryByText(/held them fixed/)).toBeNull()
  expect(
    row.getByRole('button', { name: 'Try in Optimize · Anby' })
  ).toBeTruthy()
  fireEvent.click(
    row.getByRole('button', { name: 'Try maximum level in Optimize · Anby' })
  )
  const dialog = within(await screen.findByRole('dialog'))
  await dialog.findByText(/Best eligible roll with this gear/)
  expect(
    within(dialog.getByText('From')).getByRole('img', { name: 'Billy' })
  ).toBeTruthy()
  expect(db.discs.get(pin)?.level).toBe(12)
})

it('keeps both manual checks across Review and Home only for the same equipment and setup', async () => {
  const { db, pin, config } = inventory()
  db.discFarming.set({ combinationLimit: 0 })
  const { router } = renderPage(db, {
    route: '/discs?view=review',
    element: (
      <Routes>
        <Route path="/discs" element={<PageDiscs />} />
        <Route path="/" element={<PageHome />} />
      </Routes>
    ),
  })
  await expandDiscs()
  for (const article of await screen.findAllByRole('article')) {
    const row = within(article)
    fireEvent.click(
      await row.findByRole('button', { name: 'Check combinations · Anby' })
    )
    await row.findByText(/With other gear now/)
  }
  expect(screen.getAllByText(/With other gear now/)).toHaveLength(2)
  await act(() => router.navigate('/'))
  await waitFor(() =>
    expect(
      screen.getAllByRole('link', { name: /Anby.*Consider/ })
    ).toHaveLength(2)
  )
  expect(screen.queryByRole('link', { name: /to lock/ })).toBeNull()
  fireEvent.click(screen.getByRole('link', { name: 'Open Disc Review' }))
  await waitFor(() =>
    expect(screen.getAllByText(/With other gear now/)).toHaveLength(2)
  )
  act(() => db.optConfigs.set(config, { useEquipped: false }))
  expect(screen.queryByText(/With other gear now/)).toBeNull()
  act(() => db.optConfigs.set(config, { useEquipped: true }))
  const copy = db.discs.get(pin)!
  act(() => {
    db.discs.remove(pin)
    db.discs.set(pin, copy)
    db.discReviews.select([pin])
  })
  await expandDiscs()
  await screen.findAllByRole('button', { name: 'Check combinations · Anby' })
  expect(screen.queryByText(/With other gear now/)).toBeNull()
})

it('keeps focus in the assessment queue when a combination improves a build', async () => {
  const { db } = inventory()
  db.discFarming.set({ combinationLimit: 0 })
  renderPage(db, {
    route: '/discs?view=review&filter=assess',
    element: <PageDiscs />,
  })
  await expandDiscs()
  const [check] = await screen.findAllByRole('button', {
    name: 'Check combinations · Anby',
  })
  act(() => check.focus())
  fireEvent.click(check)
  await screen.findByText(/With other gear now/)
  expect(document.activeElement).toBe(check)
  act(() => screen.getByRole('combobox', { name: 'Show discs' }).focus())
  expect(screen.getAllByRole('article')).toHaveLength(2)
  // Manual work ends at completion. A changed eligibility rule invalidates
  // its evidence and cannot quietly restart a Search at a work limit of zero.
  act(() => db.charMeta.set('Billy', { keepGear: true }))
  await waitFor(() =>
    expect(
      screen.getAllByRole('button', {
        name: 'Check combinations · Anby',
      })
    ).toHaveLength(2)
  )
})
