import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import PageInventory from '@zenless-companion/zzz/page-inventory'
import page_inventory from '../../../../libs/zzz/localization/assets/locales/en/page_inventory.json'
import { i18n, page } from './inventoryTestUtils'

beforeAll(() => {
  i18n.addResourceBundle('en', 'page_inventory', page_inventory)
})

function inventory(route: string) {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  render(page(db, <PageInventory />, i18n, route))
  return (parts: object) => {
    act(() => {
      db.accountData.receive({ version: 1, ...parts })
    })
  }
}

// Synthetic stock, with IDs from inventory_gen.json (ZZZ 3.4 ItemTemplateTb).
it('distinguishes missing stock and limits counts, search and filters to visible categories', async () => {
  const receive = inventory('/items')
  const tab = () => screen.getByRole('link', { current: 'page' }).textContent
  expect(tab()).toBe('Items')
  screen.getByText('Items haven’t been imported')
  receive({ items: [], interKnotLevel: 60, gameVersion: '3.4' })
  screen.getByText('Inter-Knot Level 60 · ZZZ 3.4')
  expect(tab()).toBe('Items 0')
  screen.getByText('No currencies, resources or materials to show.')
  const hidden = [
    { id: 130, count: 12 }, // Cloud Crest has no icon
    { id: 220, count: 8 }, // Formerly in Other items
    { id: 99999999, count: 7 },
  ]
  receive({ items: hidden })
  expect(tab()).toBe('Items 0')
  screen.getByText('No currencies, resources or materials to show.')
  expect(screen.queryByRole('textbox')).toBeNull()
  receive({
    items: [
      { id: 10, count: 1234567 },
      { id: 501, count: 0, recoveredAt: 1766000000 },
      { id: 300001, count: 45 },
      { id: 100110, count: 20 },
      ...hidden,
    ],
  })
  expect(tab()).toBe('Items 4')
  expect(screen.getAllByRole('listitem')).toHaveLength(4)
  screen.getByText('1,234,567')
  screen.getByText('0', { selector: 'strong' })
  screen.getByText(/Last recovery/)
  screen.getByText('Basic Physical Chip')
  expect(screen.queryByText('Other items')).toBeNull()
  const search = (value: string) =>
    fireEvent.change(screen.getByRole('textbox'), { target: { value } })
  search('investigator')
  expect(screen.getByRole('listitem').textContent).toContain(
    'Trainee Investigator Log'
  )
  search('100110')
  expect(screen.getByRole('listitem').textContent).toContain(
    'Basic Physical Chip'
  )
  for (const term of ['Cloud Crest', ...hidden.map(({ id }) => String(id))]) {
    search(term)
    screen.getByText('No matches')
  }
  search('Dennies')
  receive({ bangboo: [] })
  screen.getByText('1,234,567')
  receive({
    items: [
      { id: 10, count: 100 },
      { id: 300001, count: 25 },
    ],
  })
  expect(within(screen.getByRole('listitem')).getByText('100')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))
  expect(document.activeElement).toBe(screen.getByRole('textbox'))
  fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' })
  const leveling = await screen.findByRole('option', {
    name: 'Level-up materials',
  })
  expect(screen.queryByRole('option', { name: 'Other items' })).toBeNull()
  fireEvent.click(leveling)
  expect(screen.getByRole('listitem').textContent).toContain(
    'Trainee Investigator Log'
  )
  search('denny')
  fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }))
  expect(document.activeElement).toBe(screen.getByRole('textbox'))
  expect(screen.getAllByRole('listitem')).toHaveLength(2)
})

it('excludes Eous from the inventory and keeps unfamiliar Bangboo searchable', () => {
  const receive = inventory('/bangboo')
  receive({
    items: [
      { id: 10, count: 50 },
      { id: 220, count: 1 },
    ],
  })
  screen.getByRole('link', { name: 'Items 1' })
  screen.getByText('Bangboo haven’t been imported')
  const shark = {
    id: 54001,
    level: 60,
    promotion: 5,
    rank: 2,
    skills: [{ type: 2, level: 5 }],
    obtainedAt: 1730000000,
  }
  const eous = { id: 50001, level: 1, promotion: 0, rank: 1, skills: [] }
  receive({
    bangboo: [
      eous,
      shark,
      { ...shark, id: 99999999, skills: [], obtainedAt: undefined },
    ],
  })
  expect(screen.queryByText('Eous')).toBeNull()
  screen.getByRole('link', { current: 'page', name: 'Bangboo 2' })
  screen.getByText('Sharkboo')
  screen.getByText('Skill 2 · Level 5')
  screen.getByText(/Obtained/)
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '50001' } })
  screen.getByText('No matches')
  fireEvent.change(screen.getByRole('textbox'), {
    target: { value: '99999999' },
  })
  expect(screen.getByRole('listitem').textContent).toMatch(
    /Bangboo #99999999.*Level 60 · Rank 2 · Promotion 5/
  )
  receive({ bangboo: [eous] })
  screen.getByRole('link', { current: 'page', name: 'Bangboo 0' })
  screen.getByText('No Bangboo in this inventory.')
  receive({ bangboo: [] })
  screen.getByText('No Bangboo in this inventory.')
})
