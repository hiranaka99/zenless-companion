import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createTestDBStorage } from '@zenless-companion/common/database'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import { renderPage, tokenContrast } from './characterTestUtils'

function renderAnby(width = 1440, others: CharacterKey[] = []) {
  const database = new ZzzDatabase(1, createTestDBStorage())
  for (const key of ['Anby', ...others] as const)
    database.chars.getOrCreate(key)
  renderPage(database, { width })
}

it('keeps the count readable whether selected or not', () => {
  renderAnby()
  const specialty = within(screen.getByRole('group', { name: 'Specialty' }))
  const checkCount = (pressed: boolean) => {
    const option = specialty.getByRole('button', { name: 'Stun, 1', pressed })
    expect(tokenContrast(within(option).getByText('1'))).toBeGreaterThanOrEqual(
      4.5
    )
  }
  checkCount(false)
  fireEvent.click(specialty.getByRole('button', { name: 'Stun, 1' }))
  checkCount(true)
})

it('keeps sort, Add and the full filter drawer operable on a narrow roster', async () => {
  // libs/zzz/stats/Data/Characters/{Anby,Nicole}.json
  renderAnby(320, ['Nicole'])
  expect(screen.getByRole('textbox', { name: 'Agent name' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Add Agent' })).toBeTruthy()
  const sort = screen.getByRole('button', { name: 'Descending' })
  expect(sort.textContent).toBe('')
  fireEvent.click(sort)
  expect(screen.getByRole('button', { name: 'Ascending' })).toBe(sort)
  const more = screen.getByRole('button', { name: 'Filters' })
  fireEvent.click(more)
  const drawer = within(screen.getByRole('dialog', { name: 'Filters' }))
  expect(drawer.getByRole('button', { name: 'Lumiflux, 0' })).toBeTruthy()
  expect(drawer.getByRole('button', { name: 'Rank A, 2' })).toBeTruthy()
  // Nobody would be left with either of these.
  for (const name of ['Rank S, 0', 'Armorer, 0'])
    expect(drawer.getByRole('button', { name })).toHaveProperty(
      'disabled',
      true
    )
  fireEvent.click(drawer.getByRole('button', { name: 'Support, 1' }))
  expect(drawer.getByRole('status').textContent).toBe('1 of 2 Agents')
  expect(
    drawer.getByRole('button', { name: 'Stun, 1', pressed: false })
  ).toBeTruthy()
  fireEvent.keyDown(drawer.getByRole('button', { name: 'Close' }), {
    key: 'Escape',
  })
  expect(await screen.findByRole('button', { name: 'Filters 1' })).toBe(more)
  await waitFor(() => expect(document.activeElement).toBe(more))
  fireEvent.click(more)
  fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
  expect(screen.getByRole('status').textContent).toBe('2 Agents')
  fireEvent.click(screen.getByRole('button', { name: 'Close' }))
  expect(await screen.findByRole('button', { name: 'Filters' })).toBe(more)
  expect(screen.getByRole('button', { name: 'Ascending' })).toBe(sort)
})

it('keeps picker search and compact sorting available after filtering in the drawer', async () => {
  renderAnby(360)
  fireEvent.click(screen.getByRole('button', { name: 'Add Agent' }))
  const search = await screen.findByRole('textbox', { name: 'Agent name' })
  // libs/zzz/stats/Data/Characters/{Anby,Soldier0Anby}.json:3–5
  fireEvent.change(search, { target: { value: 'Anby' } })
  const sort = screen.getByRole('button', { name: 'Descending' })
  expect(sort.textContent).toBe('')
  fireEvent.click(sort)
  expect(screen.getByRole('button', { name: 'Ascending' })).toBe(sort)
  fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
  const drawer = within(screen.getByRole('dialog', { name: 'Filters' }))
  const specialty = within(drawer.getByRole('group', { name: 'Specialty' }))
  const status = drawer.getByRole('status')
  expect(status.textContent).toMatch(/^1 of \d+ Agents$/)
  const attribute = within(drawer.getByRole('group', { name: 'Attribute' }))
  expect(
    attribute.getByRole('button', { name: /^Electric, \d+/, pressed: false })
  ).toBeTruthy()
  fireEvent.click(specialty.getByRole('button', { name: 'Attack, 1' }))
  expect(status.textContent).toMatch(/^1 of \d+ Agents$/)
  expect(
    specialty.getByRole('button', { name: 'Attack, 1', pressed: true })
  ).toBeTruthy()
  expect(
    specialty.getByRole('button', { name: /^Stun, \d+/, pressed: false })
  ).toBeTruthy()
  fireEvent.click(drawer.getByRole('button', { name: 'Reset' }))
  expect(status.textContent).toMatch(/^1 of \d+ Agents$/)
  fireEvent.click(drawer.getByRole('button', { name: 'Close' }))
  expect(await screen.findByRole('textbox', { name: 'Agent name' })).toBe(
    search
  )
  expect(search).toHaveProperty('value', 'Anby')
  expect(screen.getByRole('button', { name: 'Filters' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Ascending' })).toBe(sort)
})

it('lets the keyboard leave the sort menu without closing the Agent picker', async () => {
  renderAnby(390)
  fireEvent.click(screen.getByRole('button', { name: 'Add Agent' }))
  const sortBy = await screen.findByRole('button', { name: 'Level' })
  act(() => sortBy.focus())
  fireEvent.click(sortBy)
  const menu = await screen.findByRole('menu')
  expect(menu.contains(document.activeElement)).toBe(true)
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
  await waitFor(() => expect(document.activeElement).toBe(sortBy))
  expect(screen.getByRole('textbox', { name: 'Agent name' })).toBeTruthy()
})

it('stops once at each filter and moves through its choices with the arrows', async () => {
  renderAnby(1440, ['Billy', 'Nicole'])
  const options = within(screen.getByRole('group', { name: 'Specialty' }))
    .getAllByRole<HTMLButtonElement>('button')
    .filter(({ disabled }) => !disabled)
  expect(options).toHaveLength(3)
  const stops = () => options.filter(({ tabIndex }) => tabIndex === 0)
  expect(stops()).toEqual([options[0]])
  act(() => options[0].focus())
  const press = (key: string) =>
    fireEvent.keyDown(document.activeElement!, { key })
  press('ArrowRight')
  expect(document.activeElement).toBe(options[1])
  expect(stops()).toEqual([options[1]])
  press('ArrowLeft')
  press('ArrowLeft')
  expect(document.activeElement).toBe(options.at(-1))
  press('Home')
  expect(document.activeElement).toBe(options[0])
})
