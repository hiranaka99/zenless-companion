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
import { vi } from 'vitest'
import { SolverWorker } from '../../../../tools/testing/SolverWorker'
import { i18n, renderPage } from './characterTestUtils'
import { addDisc, addSearchDiscs } from './gearTestUtils'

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
  const number = pin.replace(/^zzz_disc_/, '')
  const row = await screen.findByRole('article', {
    name: new RegExp(`Copy ${number}$`),
  })
  const open = await within(row).findByRole('button', {
    name: 'Try in Optimize for Anby',
  })
  act(() => open.focus())
  fireEvent.click(open)
  const dialog = await screen.findByRole('dialog', {
    name: 'Optimize for Anby',
  })
  await within(dialog).findByText(/Equipped .* → pinned /)
  expect(dialog.textContent).toContain(`Copy ${number}`)
  expect(dialog.textContent).toMatch(/PEN.*Disc 5From Billy/)
  fireEvent.click(
    within(dialog).getByRole('button', { name: 'Back to Review' })
  )
  await waitFor(() => expect(document.activeElement).toBe(open))
  expect(router.state.location.search).toBe('?view=review&filter=pending')
  expect(state()).toEqual(before)
})

it('cancels the comparison in Farming and allows a fresh Search without losing the selected stage', async () => {
  const { db } = inventory()
  const { router } = renderPage(db, {
    route: '/discs?view=farming&stage=12251006&agent=Anby&slot=1',
    element: <PageDiscs />,
  })
  const results = db.generatedBuildList.values
  const [open] = await screen.findAllByRole('button', {
    name: 'Try in Optimize for Anby',
  })
  fireEvent.click(open)
  const dialog = within(await screen.findByRole('dialog'))
  fireEvent.click(await dialog.findByRole('button', { name: 'Cancel Search' }))
  expect(dialog.getByText('Search canceled.')).toBeTruthy()
  fireEvent.click(dialog.getByRole('button', { name: 'Retry' }))
  await dialog.findByText(/With this copy/)
  fireEvent.click(dialog.getByRole('button', { name: 'Back to Farming' }))
  expect(router.state.location.search).toBe(
    '?view=farming&stage=12251006&agent=Anby&slot=1'
  )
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
  fireEvent.click(
    await screen.findByRole('button', { name: 'Try in Optimize for Anby' })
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
  const [open] = await screen.findAllByRole('button', {
    name: 'Try in Optimize for Anby',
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
