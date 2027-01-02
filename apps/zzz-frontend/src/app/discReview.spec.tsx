import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import PageDiscs from '@zenless-companion/zzz/page-discs'
import { addDisc, astralVoiceDisc } from './gearTestUtils'
import Header from './Header'
import { i18n, page } from './inventoryTestUtils'

function DiscsWithHeader() {
  return (
    <>
      <Header />
      <PageDiscs />
    </>
  )
}

it('reviews copies separately, filters by source using the keyboard and preserves the Inventory selection', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  const first = db.discs.new({ ...astralVoiceDisc, location: 'Anby' })
  const second = db.discs.new(astralVoiceDisc)
  db.discs.new({ ...astralVoiceDisc, setKey: 'SwingJazz' })
  db.generatedBuildList.saveBuild({
    agent: 'Nicole',
    name: 'Jazz squad',
    gear: {
      discIds: {
        1: undefined,
        2: undefined,
        3: undefined,
        4: second,
        5: undefined,
        6: undefined,
      },
    },
  })
  const translations = i18n.cloneInstance({ forkResourceStore: true })
  translations.addResource('en', 'disc', 'review.all', 'Every disc')
  render(page(db, <DiscsWithHeader />, translations))
  fireEvent.change(screen.getByLabelText('Search discs'), {
    target: { value: 'Astral' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Select discs' }))
  const checks = await screen.findAllByRole('checkbox', {
    name: /Select Astral Voice/,
  })
  expect(checks).toHaveLength(2)
  for (const check of checks) fireEvent.click(check)
  fireEvent.click(screen.getByRole('button', { name: 'Send to Disc Review' }))
  const rows = await screen.findAllByRole('article')
  expect(document.activeElement).toBe(
    screen.getByRole('link', { name: 'Disc Review', current: 'page' })
  )
  expect(rows).toHaveLength(2)
  const worn = rows.find((row) =>
    within(row).queryByRole('img', { name: 'Anby' })
  )!
  const spare = rows.find((row) => row !== worn)!
  expect(spare.textContent).toContain('Jazz squad')
  expect(worn.textContent).not.toContain('Jazz squad')
  expect(worn.textContent).toMatch(/Astral Voice.*Slot 4.*Rank S.*Level 0/)
  expect(worn.textContent).toContain('CRIT Rate')
  expect(worn.textContent).toContain('Selected')
  expect(worn.getAttribute('aria-label')).not.toBe(
    spare.getAttribute('aria-label')
  )
  expect(db.discs.get(first)).toMatchObject({
    lock: false,
    trash: false,
    location: 'Anby',
  })
  expect(spare.textContent).toContain('Selected')
  act(() => {
    db.discs.set(second, {
      level: 3,
      substats: [...astralVoiceDisc.substats, { key: 'pen', upgrades: 1 }],
    })
  })
  const filter = screen.getByRole('combobox', { name: 'Show discs' })
  expect(filter.textContent).toContain('Every disc')
  act(() => filter.focus())
  fireEvent.keyDown(filter, { key: 'Enter' })
  const list = await screen.findByRole('listbox')
  expect(
    within(list)
      .getAllByRole('option')
      .map((o) => o.textContent)
  ).toEqual([
    'Every disc',
    'Pending locks',
    'Leveling candidates',
    'To assess',
    'Selected',
    'New',
    'Upgraded',
    'Uncertain match',
  ])
  fireEvent.keyDown(document.activeElement!, { key: 'End' })
  await waitFor(() =>
    expect(document.activeElement?.textContent).toBe('Uncertain match')
  )
  fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' })
  await waitFor(() =>
    expect(document.activeElement?.textContent).toBe('Upgraded')
  )
  fireEvent.keyDown(document.activeElement!, { key: 'Enter' })
  expect(screen.getAllByRole('article')).toEqual([spare])
  await waitFor(() => expect(document.activeElement).toBe(filter))
  fireEvent.click(screen.getByRole('link', { name: 'Inventory' }))
  expect(screen.getByDisplayValue('Astral')).toBeTruthy()
  expect(
    screen.getAllByRole('checkbox', {
      name: /Select Astral Voice/,
      checked: true,
    })
  ).toHaveLength(2)
})

it('resumes in the right database and reopens only a real upgrade while Review is closed', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  const other = new ZzzDatabase(2, createTestSandboxStorage())
  const { rerender } = render(page(db, <DiscsWithHeader />))
  const open = (name: string) =>
    fireEvent.click(screen.getByRole('link', { name }))
  open('Live Farming')
  fireEvent.click(await screen.findByRole('link', { name: /^Disc Review/ }))
  expect(await screen.findByText(/No discs to review/)).toBeTruthy()
  let id = ''
  act(() => {
    id = db.discs.new(astralVoiceDisc)
  })
  expect(screen.getByRole('article').textContent).toContain('New')
  open('Inventory')
  act(() => {
    db.discs.set(id, { lock: true, location: 'Anby' })
    db.displayDisc.set({ ascending: true })
  })
  open('Live Farming')
  fireEvent.click(await screen.findByRole('link', { name: /^Disc Review/ }))
  expect(screen.getByRole('article').textContent).toContain('New')
  expect(screen.getByRole('article').textContent).toContain(
    'Locked in Inventory'
  )
  rerender(page(other, <DiscsWithHeader />))
  expect(screen.queryByRole('article')).toBeNull()
  act(() => {
    db.discs.set(id, {
      level: 3,
      substats: [...astralVoiceDisc.substats, { key: 'pen', upgrades: 1 }],
    })
  })
  rerender(page(db, <DiscsWithHeader />))
  const row = screen.getByRole('article')
  expect(row.textContent).toContain('Upgraded')
  expect(within(row).getByRole('img', { name: 'Anby' })).toBeTruthy()
  expect(row.textContent).toContain('PEN')
  expect(row.textContent).toContain('Locked in Inventory')
  expect(row.textContent).not.toContain('Last reported in game')
  act(() => {
    db.discs.remove(id)
  })
  expect(screen.queryByRole('article')).toBeNull()
})

it('dismisses discs one by one or by filter, keeps them in Inventory and moves the focus along', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  const ids = [
    db.discs.new(astralVoiceDisc),
    addDisc(db, '1'),
    addDisc(db, '2'),
  ]
  db.discReviews.select(ids)
  const added = addDisc(db, '3')
  render(page(db, <PageDiscs />, i18n, '/discs?view=review'))
  const listed = () => db.discReviews.get().rows.map(({ id }) => id)
  const dismissals = () => screen.getAllByTitle('Dismiss')
  await screen.findAllByRole('article')
  expect(listed()).toEqual([added, ...ids])

  const [firstButton, nextButton] = dismissals()
  act(() => firstButton.focus())
  fireEvent.click(firstButton)
  expect(listed()).toEqual(ids)
  expect(document.activeElement).toBe(nextButton)
  expect(
    screen.getByText(/Dismissed 1 disc\. It stays in Inventory\./)
  ).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(listed()).toEqual([added, ...ids])
  expect(screen.queryByText(/Dismissed/)).toBeNull()

  const filter = screen.getByRole('combobox', { name: 'Show discs' })
  act(() => filter.focus())
  fireEvent.keyDown(filter, { key: 'Enter' })
  fireEvent.keyDown(await screen.findByRole('option', { name: 'Selected' }), {
    key: 'Enter',
  })
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss 3 discs' }))
  expect(listed()).toEqual([added])

  fireEvent.keyDown(filter, { key: 'Enter' })
  fireEvent.keyDown(await screen.findByRole('option', { name: 'All discs' }), {
    key: 'Enter',
  })
  const last = screen.getByRole('button', { name: 'Dismiss 1 disc' })
  act(() => last.focus())
  fireEvent.click(last)
  expect(await screen.findByText('No discs to review')).toBeTruthy()
  expect(db.discs.keys).toHaveLength(4)
  const undo = screen.getByRole('button', { name: 'Undo' })
  expect(document.activeElement).toBe(undo)
  fireEvent.click(undo)
  expect(listed()).toEqual([added])
  expect(document.activeElement).toBe(
    screen.getByRole('region', { name: 'Disc Review' })
  )
})

it('returns to the list after dismissing the disc opened from Home', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  const id = db.discs.new(astralVoiceDisc)
  const other = addDisc(db, '1')
  db.discReviews.select([id, other])
  const copy = db.discReviews.copyKey(db.discReviews.get().rows[0])
  render(page(db, <PageDiscs />, i18n, `/discs?view=review&copy=${copy}`))
  fireEvent.click(await screen.findByTitle('Dismiss'))
  expect(screen.getAllByRole('article')).toHaveLength(1)
  expect(screen.queryByText(/no longer available/)).toBeNull()
  expect(db.discReviews.get().rows).toMatchObject([{ id: other }])
})

it('dismisses only the discs without a farming match from their section', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.chars.getOrCreate('Ellen')
  db.teams.getOrCreate('Ellen')
  addDisc(db, '1', { location: 'Ellen' })
  db.discFarming.set({ manual: ['Ellen'] })
  // Shared in-game recommendations, see discAdvice.spec.tsx.
  const match = addDisc(db, '4', {
    setKey: 'WoodpeckerElectro',
    mainStatKey: 'crit_dmg_',
    substats: astralVoiceDisc.substats,
  })
  const unmatched = addDisc(db, '4', {
    mainStatKey: 'hp_',
    level: 15,
    substats: [
      { key: 'atk_', upgrades: 1 },
      { key: 'def_', upgrades: 1 },
      { key: 'crit_', upgrades: 1 },
      { key: 'pen', upgrades: 5 },
    ],
  })
  db.discReviews.select([match, unmatched])
  render(page(db, <PageDiscs />, i18n, '/discs?view=review'))
  fireEvent.click(
    await screen.findByRole('button', {
      name: 'Dismiss all without a farming match',
    })
  )
  expect(db.discReviews.get().rows).toMatchObject([{ id: match }])
})
