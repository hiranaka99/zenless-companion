import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import PageCharacter from '@zenless-companion/zzz/page-characters'
import PageDiscs from '@zenless-companion/zzz/page-discs'
import { Route, Routes } from 'react-router-dom'
import { renderPage } from './characterTestUtils'
import { addDisc } from './gearTestUtils'

const button = (name: string) => screen.getByRole('button', { name })
const link = (name: string) => screen.getByRole('link', { name })

it('opens Inventory by default and keeps the search, filters and selection across Farming', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  addDisc(db, '1')
  addDisc(db, '2')
  const { router } = renderPage(db, { route: '/discs', element: <PageDiscs /> })
  const search = () =>
    screen.getByRole<HTMLInputElement>('textbox', { name: 'Search discs' })
  fireEvent.change(search(), { target: { value: 'Swing' } })
  fireEvent.click(
    within(screen.getByRole('group', { name: 'Slot' })).getByRole('button', {
      name: 'Slot 1',
    })
  )
  fireEvent.click(button('Select discs'))
  fireEvent.click(screen.getByRole('checkbox', { name: /Swing Jazz Slot 1/ }))
  fireEvent.click(link('Farming'))
  expect(await screen.findByText('No watched Agents yet')).toBeTruthy()
  expect(router.state.location.search).toBe('?view=farming')
  expect(screen.queryByRole('textbox', { name: 'Search discs' })).toBeNull()
  fireEvent.click(link('Inventory'))
  expect(search().value).toBe('Swing')
  expect(screen.getByRole('checkbox', { checked: true })).toBeTruthy()
  expect(screen.getAllByRole('checkbox')).toHaveLength(1)
})

it('opens Farming directly and shows the game recommendations without an import', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  renderPage(db, {
    route: '/discs?view=farming',
    element: <PageDiscs />,
    width: 320,
  })
  const add = await screen.findByRole('button', { name: 'Watch an Agent' })
  act(() => add.focus())
  fireEvent.click(add)
  const search = screen.getByRole('textbox', { name: 'Agent name' })
  expect(document.activeElement).toBe(search)
  fireEvent.keyDown(search, { key: 'Escape' })
  await waitFor(() => expect(document.activeElement).toBe(add))
  fireEvent.click(add)
  fireEvent.change(screen.getByRole('textbox', { name: 'Agent name' }), {
    target: { value: 'Ellen' },
  })
  fireEvent.click(screen.getByRole('button', { name: /^Ellen / }))
  const guide = await screen.findByRole('region', { name: 'Ellen' })
  // ZZZ 3.4, as verified in libs/zzz/stats/src/executors/gen-stats/recommendedDiscs.spec.ts
  // https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/FileCfg/EquipmentAutoTemplateTb.json#L617-L650
  expect(guide.textContent).toContain('In-game recommendations · Unranked')
  expect(guide.textContent).toContain('Polar Metal')
  expect(guide.textContent).toContain('Woodpecker Electro')
  expect(guide.textContent).toMatch(
    /Slot 4.*CRIT DMG.*CRIT Rate.*Slot 5.*Ice DMG.*ATK%.*Slot 6.*ATK%/
  )
  expect(screen.queryByText('No watched Agents yet')).toBeNull()
  expect(db.chars.size).toBe(0)
  expect(db.plans.isEmpty).toBe(true)
})

it('orders multiple watched Agents, remembers their priority and returns focus on removal', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  const options = { route: '/discs?view=farming', element: <PageDiscs /> }
  const { unmount } = renderPage(db, options)
  for (const name of ['Ellen', 'Billy']) {
    fireEvent.click(
      await screen.findByRole('button', { name: 'Watch an Agent' })
    )
    const picker = within(screen.getByRole('dialog'))
    expect(picker.queryByRole('button', { name: /^Ellen / }) === null).toBe(
      name === 'Billy'
    )
    fireEvent.click(
      picker.getByRole('button', { name: new RegExp(`^${name} `) })
    )
    await screen.findByRole('region', { name })
  }
  const watched = () =>
    screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
  expect(watched()).toEqual(['Ellen', 'Billy'])
  const up = button('Move Billy up')
  act(() => up.focus())
  fireEvent.click(up)
  expect(document.activeElement).toBe(up)
  expect(watched()).toEqual(['Billy', 'Ellen'])
  unmount()
  renderPage(new ZzzDatabase(1, db.storage), options)
  expect(watched()).toEqual(['Billy', 'Ellen'])
  fireEvent.click(button('Move Billy down'))
  expect(watched()).toEqual(['Ellen', 'Billy'])
  fireEvent.click(button('Stop watching Ellen'))
  expect(watched()).toEqual(['Billy'])
  expect(document.activeElement).toBe(button('Watch an Agent'))
})

const pages = (
  <Routes>
    <Route path="/characters/*" element={<PageCharacter />} />
    <Route path="/discs" element={<PageDiscs />} />
  </Routes>
)

it('previews an unowned Agent from Agents and watches them in the same list without adding them to the roster', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  db.discFarming.set({ manual: ['Billy'] })
  const { router } = renderPage(db, { element: pages })
  fireEvent.click(button('Farm for an Agent'))
  fireEvent.click(screen.getByRole('button', { name: /^Ellen / }))
  const preview = await screen.findByRole('region', { name: 'Ellen' })
  expect(router.state.location.search).toBe('?view=farming&agent=Ellen')
  expect(db.discFarming.get().manual).toEqual(['Billy'])
  fireEvent.click(within(preview).getByRole('button', { name: 'Watch Ellen' }))
  expect(db.discFarming.get().manual).toEqual(['Billy', 'Ellen'])
  expect(db.chars.size).toBe(0)
  expect(screen.getAllByRole('region', { name: 'Ellen' })).toHaveLength(1)
  fireEvent.click(button('Stop watching Ellen'))
  expect(db.discFarming.get().manual).toEqual(['Billy'])
})

it('opens an owned Agent’s watched profile directly from their page without reordering it', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  db.chars.getOrCreate('Ellen')
  db.discFarming.set({ manual: ['Billy', 'Ellen'] })
  renderPage(db, { route: '/characters/Ellen', element: pages })
  const open = await screen.findByRole('link', { name: 'Farm discs for Ellen' })
  fireEvent.click(open)
  const profile = await screen.findByRole('region', { name: 'Ellen' })
  expect(document.activeElement).toBe(profile)
  expect(db.discFarming.get().manual).toEqual(['Billy', 'Ellen'])
  fireEvent.click(button('Move Ellen up'))
  expect(db.discFarming.get().manual).toEqual(['Ellen', 'Billy'])
  expect(db.chars.keys).toEqual(['Ellen'])
})
