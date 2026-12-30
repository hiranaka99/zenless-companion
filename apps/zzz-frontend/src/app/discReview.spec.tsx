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
import PageDiscs from '@zenless-companion/zzz/page-discs'
import type { IDisc } from '@zenless-companion/zzz/schema'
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

// Synthetic copies of the spare in discInventory.spec.
const disc: IDisc = {
  setKey: 'AstralVoice',
  rarity: 'S',
  slotKey: '4',
  mainStatKey: 'hp_',
  level: 0,
  substats: [
    { key: 'atk_', upgrades: 1 },
    { key: 'def_', upgrades: 1 },
    { key: 'crit_', upgrades: 1 },
  ],
  location: '',
  lock: false,
  trash: false,
}

it('reviews copies separately, filters decisions by keyboard and preserves the Inventory selection', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  const first = db.discs.new({ ...disc, location: 'Anby' })
  const second = db.discs.new(disc)
  db.discs.new({ ...disc, setKey: 'SwingJazz' })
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
  translations.addResource('en', 'disc', 'review.keep', 'Save for later use')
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
  const worn = rows.find((row) => row.textContent?.includes('Anby'))!
  const spare = rows.find((row) => row !== worn)!
  expect(spare.textContent).toContain('Jazz squad')
  expect(worn.textContent).not.toContain('Jazz squad')
  expect(worn.textContent).toMatch(/Astral Voice.*Slot 4.*Rank S.*Level 0/)
  expect(worn.textContent).toContain('CRIT Rate')
  expect(worn.textContent).toContain('Selected')
  expect(worn.getAttribute('aria-label')).not.toBe(
    spare.getAttribute('aria-label')
  )
  const keep = within(worn).getByRole('button', { name: 'Save for later use' })
  fireEvent.click(keep)
  expect(keep.getAttribute('aria-pressed')).toBe('true')
  expect(db.discs.get(first)).toMatchObject({
    lock: false,
    trash: false,
    location: 'Anby',
  })
  fireEvent.click(within(worn).getByRole('button', { name: 'Undo' }))
  expect(keep.getAttribute('aria-pressed')).toBe('false')
  fireEvent.click(within(spare).getByRole('button', { name: 'Review later' }))
  const filter = screen.getByRole('combobox', { name: 'Show discs' })
  act(() => filter.focus())
  fireEvent.keyDown(filter, { key: 'Enter' })
  await screen.findByRole('listbox')
  fireEvent.keyDown(document.activeElement!, { key: 'End' })
  await waitFor(() =>
    expect(document.activeElement?.textContent).toBe('Reviewed')
  )
  fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' })
  await waitFor(() =>
    expect(document.activeElement?.textContent).toBe('Review later')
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
    id = db.discs.new(disc)
  })
  expect(screen.getByRole('article').textContent).toContain('New')
  const level = screen.getByRole('button', { name: 'Try leveling' })
  fireEvent.click(level)
  open('Inventory')
  act(() => {
    db.discs.set(id, { lock: true, location: 'Anby' })
    db.displayDisc.set({ ascending: true })
  })
  open('Live Farming')
  fireEvent.click(await screen.findByRole('link', { name: /^Disc Review/ }))
  expect(
    screen.getByRole('button', { name: 'Try leveling', pressed: true })
  ).toBeTruthy()
  rerender(page(other, <DiscsWithHeader />))
  expect(screen.queryByRole('article')).toBeNull()
  act(() => {
    db.discs.set(id, {
      level: 3,
      substats: [...disc.substats, { key: 'pen', upgrades: 1 }],
    })
  })
  rerender(page(db, <DiscsWithHeader />))
  const row = screen.getByRole('article')
  expect(row.textContent).toContain('Upgraded')
  expect(row.textContent).toContain('Anby')
  expect(row.textContent).toContain('PEN')
  expect(row.textContent).toContain('Locked in Inventory')
  expect(row.textContent).not.toContain('Last reported in game')
  expect(
    screen.getByRole('button', { name: 'Try leveling', pressed: false })
  ).toBeTruthy()
  act(() => {
    db.discs.remove(id)
  })
  expect(screen.queryByRole('article')).toBeNull()
})
