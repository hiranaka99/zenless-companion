import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import { DatabaseContext } from '@zenless-companion/zzz/db-ui'
import * as validation from '@zenless-companion/zzz/formula/validation'
import { registerEnglish } from '@zenless-companion/zzz/i18n'
import PageSquads from '@zenless-companion/zzz/page-squads'
import PageSimulate from '@zenless-companion/zzz/page-squads/simulate'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import char_Soldier11_gen from '../../../../libs/zzz/dm-localization/assets/locales/en/char_Soldier11_gen.json'
import { SolverWorker } from '../../../../tools/testing/SolverWorker'
import { testDatabaseContext } from '../../../../tools/testing/testDatabaseContext'

const run = { timeout: 60000 }
const scrollIntoView = vi.fn()

beforeEach(() => {
  registerEnglish({ char_Soldier11_gen })
  scrollIntoView.mockReset()
  Element.prototype.scrollIntoView = scrollIntoView
  vi.stubGlobal('Worker', SolverWorker)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function setup(
  agents: CharacterKey[] = ['Soldier11', 'Norma', 'Lucy'],
  owned = agents
) {
  const database = new ZzzDatabase(1, createTestSandboxStorage())
  database.enableFormulaValidation(validation)
  for (const key of owned) {
    database.chars.getOrCreate(key)
    database.chars.set(key, { level: 60, promotion: 5, core: 6 })
  }
  const id = database.namedSquads.create({
    name: 'Fire',
    agents,
    bangboo: 'Snap',
  })!
  const router = createMemoryRouter(
    [
      { path: '/squads', element: <PageSquads /> },
      { path: '/simulate/:squadId', element: <PageSimulate /> },
      { path: '*', element: null },
    ],
    { initialEntries: [`/simulate/${id}`] }
  )
  const open = () =>
    render(
      <DatabaseContext.Provider value={testDatabaseContext(database)}>
        <RouterProvider router={router} />
      </DatabaseContext.Provider>
    )
  return { database, id, open, router }
}
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const click = (name: string) => fireEvent.click(button(name))
const choose = (name: string) =>
  fireEvent.click(screen.getByRole('radio', { name }))
const isChosen = (name: string) =>
  screen.getByRole<HTMLInputElement>('radio', { name }).checked
const damage = () => screen.getByRole('status').textContent

it('simulates a squad, and plays the rotation again with other gear', async () => {
  const { database, id, open, router } = setup()
  open()
  screen.getByRole('heading', { name: 'Fire', level: 1 })
  screen.getByText('Experimental')
  await screen.findByRole('button', { name: 'Simulate' })
  // The squad has its own.
  expect(screen.queryByRole('combobox', { name: 'Bangboo' })).toBeNull()
  choose('1 min')
  choose('Quick')
  click('Simulate')
  expect(button('Use the best so far')).toHaveProperty('disabled', true)
  await screen.findByText(/^Rotation \d+ of 40$/, undefined, run)
  screen.getByText(/^Best so far: /)

  await screen.findByRole('heading', { name: 'Damage by Agent' }, run)
  expect(damage()).toMatch(/^[\d.]+K damage in 1:00, or [\d.]+K per second$/)
  screen.getByText(/^A rough estimate: .* within 25%/)
  screen.getByRole('heading', { name: 'Rotation' })
  const coverage = screen.getByText(/recorded moves excluded for Soldier 11/)
  fireEvent.click(coverage)
  screen.getByText(/Fire Suppression \(5th-Hit\)/)
  screen.getByText('The Bangboo’s own damage')
  fireEvent.click(screen.getByText('Damage by time'))
  expect(screen.getAllByRole('row')).toHaveLength(61)
  screen.getByRole('columnheader', { name: 'Daze at the end' })
  expect(screen.getAllByRole('cell', { name: /^\d+% Daze$/ })).not.toHaveLength(
    0
  )
  // A closer look has shorter bars.
  screen.getByText('Damage per second', { selector: 'th' })
  expect(button('Zoom out')).toHaveProperty('disabled', true)
  click('Zoom in')
  screen.getByText('Damage per 0.5 seconds', { selector: 'th' })
  screen.getByText(/The numbers are for the whole fight/)
  expect(
    screen
      .getAllByRole('slider')
      .map((thumb) => thumb.getAttribute('aria-valuetext'))
  ).toEqual(['0:15.0', '0:45.0'])
  const end = screen.getByRole('slider', { name: 'End of the visible part' })
  act(() => end.focus())
  fireEvent.keyDown(end, { key: 'ArrowLeft' })
  // The chart follows a moment after the controls.
  await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(60))
  expect(end.getAttribute('aria-valuetext')).toBe('0:44.5')
  choose('Whole fight')
  await screen.findByText('Damage per second', { selector: 'th' })
  const list = document.querySelector('ol')!
  expect(list.children).toHaveLength(8)
  fireEvent.click(button(/^Show all .* entries/))
  await waitFor(() => expect(list.children.length).toBeGreaterThan(8))
  click('Show fewer entries')
  await waitFor(() => expect(list.children).toHaveLength(8))
  // Lucy's own label, with its share of the fight and of the Stuns
  const cheerOn = (await screen.findByText('In the Cheer On! state')).closest(
    'li'
  )!
  expect(cheerOn.textContent).toMatch(/Uptime \d+%.*On from \d:\d\d to \d:\d\d/)
  // What it added, or what else it raised
  expect(cheerOn.textContent).toMatch(/Damage [+-][\d.]+[KM]?|Raises \w+/)
  const uses = () =>
    within(screen.getByRole('list', { name: 'Skills' }))
      .getAllByRole('listitem')
      .map(({ textContent }) => textContent)
  for (const text of uses())
    expect(text).toMatch(/^\d:\d\d · .+ · (Soldier 11|Norma|Lucy)/)
  // Basic Attacks would cover the others, so players choose to see them.
  const isShown = (name: string) =>
    button(name).getAttribute('aria-pressed') === 'true'
  expect(isShown('Ultimate')).toBe(true)
  expect(isShown('Basic')).toBe(false)
  expect(uses().join()).not.toMatch(/Basic Attack: /)
  const count = uses().length
  click('Basic')
  expect(uses().length).toBeGreaterThan(count)
  expect(uses().join()).toMatch(/Basic Attack: /)
  // The effects of one member or source can be hidden, and even all.
  click('Lucy')
  expect(screen.queryByText('In the Cheer On! state')).toBeNull()
  click('Lucy')
  screen.getByText('In the Cheer On! state')
  for (const name of ['Enemy', 'Soldier 11', 'Norma', 'Lucy'])
    if (screen.queryByRole('button', { name, pressed: true })) click(name)
  screen.getByText('The filters hide all effects.')
  click('Show all')
  screen.getByText('In the Cheer On! state')
  expect(isShown('Basic')).toBe(true)
  // Only with Mindscape 2
  expect(screen.queryByText('When triggering Fire Suppression')).toBeNull()
  fireEvent.click(button(/^Soldier 11/))
  const hits = within(
    await screen.findByRole('region', { name: /^Soldier 11/ })
  )
  expect(hits.getAllByRole('listitem').length).toBeGreaterThan(1)
  hits.getByText('% of Agent damage')

  // It outlasts a visit to another page, with its settings.
  const before = damage()
  await act(() => router.navigate('/characters/Soldier11'))
  expect(screen.queryByRole('status')).toBeNull()
  await act(() => router.navigate(`/simulate/${id}`))
  await screen.findByRole('heading', { name: 'Damage by Agent' })
  expect(damage()).toBe(before)
  expect(isChosen('1 min')).toBe(true)
  expect(isChosen('Quick')).toBe(true)
  expect(isShown('Basic')).toBe(true)
  expect(screen.queryByText(/have changed since/)).toBeNull()

  act(() => {
    database.chars.set('Soldier11', { mindscape: 6 })
  })
  screen.getByText('Gear or settings have changed since this simulation.')
  expect(damage()).toBe(before)
  click('Play the same rotation')
  await screen.findByText(
    /more than before the change, with the same rotation$/,
    undefined,
    run
  )
  expect(damage()).not.toBe(before)
  expect(screen.queryByText(/have changed since/)).toBeNull()
  expect(isChosen('Quick')).toBe(true)
  await screen.findByText('When triggering Fire Suppression')
}, 120000)

it('lets a squad without a Bangboo choose who attacks', async () => {
  const { database, id, open, router } = setup()
  database.namedSquads.set(id, { bangboo: undefined })
  open()
  await screen.findByRole('button', { name: 'Simulate' })
  const bangboo = () => screen.getByRole('combobox', { name: 'Bangboo' })
  expect(bangboo().textContent).toBe('Ultra Jake')
  fireEvent.keyDown(bangboo(), { key: 'Enter' })
  await screen.findByRole('option', { name: 'Red Moccus' })
  // It also raises damage, so it is saved with a squad.
  expect(screen.queryByRole('option', { name: 'Pom-Pom' })).toBeNull()
  fireEvent.click(screen.getByRole('option', { name: 'No Bangboo' }))
  expect(bangboo().textContent).toBe('No Bangboo')

  choose('1 min')
  click('Simulate')
  await screen.findByText(/^Rotation \d+ of 120$/, undefined, run)
  click('Use the best so far')
  await screen.findByRole('heading', { name: 'Damage by Agent' }, run)
  expect(screen.queryByText('The Bangboo’s own damage')).toBeNull()
  await act(() => router.navigate('/squads'))
  await act(() => router.navigate(`/simulate/${id}`))
  await screen.findByRole('heading', { name: 'Damage by Agent' })
  expect(bangboo().textContent).toBe('No Bangboo')
}, 120000)

it('stops early with the best rotation so far, or without one', async () => {
  const { open, router, id } = setup()
  open()
  await screen.findByRole('button', { name: 'Simulate' })
  choose('3 min')
  await act(() => router.navigate('/optimize/Soldier11'))
  await act(() => router.navigate(`/simulate/${id}`))
  await screen.findByRole('button', { name: 'Simulate' })
  expect(isChosen('3 min')).toBe(true)
  click('Simulate')
  await screen.findByText(/^Rotation \d+ of 120$/, undefined, run)
  click('Cancel')
  expect(document.activeElement).toBe(button('Simulate'))
  expect(screen.queryByRole('status')).toBeNull()

  choose('1 min')
  click('Simulate')
  await screen.findByText(/^Rotation \d+ of 120$/, undefined, run)
  await act(() => router.navigate('/characters/Lucy'))
  await act(() => router.navigate(`/simulate/${id}`))
  await screen.findByRole('button', { name: 'Use the best so far' })
  click('Use the best so far')
  screen.getByText('Checking the best rotations…')
  await screen.findByRole('heading', { name: 'Damage by Agent' }, run)
  expect(damage()).toMatch(/in 1:00/)
  screen.getByText(/Thorough · Stopped early/)
  choose('Quick')
  screen.getByText(/Previous result · Thorough/)
  click('Simulate again')
  click('Cancel')
  expect(document.activeElement).toBe(button('Simulate again'))
  expect(damage()).toMatch(/in 1:00/)
  screen.getByText(/Previous result · Thorough/)
  choose('Thorough')
  expect(screen.queryByText(/Previous result/)).toBeNull()
}, 120000)

it('says why it has no result', async () => {
  const { open } = setup(['Anby', 'Ben'])
  open()
  fireEvent.click(await screen.findByRole('button', { name: 'Simulate' }))
  await screen.findByText(
    /no recorded fights with these Agents/,
    undefined,
    run
  )

  expect(screen.queryByRole('button', { name: 'Simulate' })).toBeNull()
  screen.getByRole('link', { name: 'Choose another squad' })
}, 60000)

it('offers a route back to Squads when a saved lineup has been emptied', async () => {
  const { open } = setup([])
  open()
  await screen.findByText(/Add an Agent to this squad/)
  expect(screen.queryByRole('link', { name: 'Open Agents' })).toBeNull()
  screen.getByRole('link', { name: 'Open Squads' })
})

it('allows a retry after a worker error', async () => {
  const { open } = setup()
  open()
  await screen.findByRole('button', { name: 'Simulate' })
  // The worker can't load, for example after an update of the site.
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubGlobal(
    'Worker',
    class {
      onerror?: (event: ErrorEvent) => void
      postMessage() {
        queueMicrotask(() =>
          this.onerror?.(new ErrorEvent('error', { message: 'Not found' }))
        )
      }
      terminate() {}
    }
  )
  click('Simulate')
  await screen.findByText(/stopped with an error/)
  expect(button('Simulate')).toBeTruthy()
}, 60000)

it('asks for Agents that are not in the roster', async () => {
  const { database, open } = setup(['Soldier11', 'Norma', 'Lucy'], ['Norma'])
  open()
  await screen.findByText(
    'Soldier 11 and Lucy must be in your Agents before you can simulate this squad.'
  )
  expect(
    screen.getByRole('link', { name: 'Open Agents' }).getAttribute('href')
  ).toBe('/characters')
  act(() => {
    database.chars.getOrCreate('Soldier11')
    database.chars.getOrCreate('Lucy')
  })
  await screen.findByRole('button', { name: 'Simulate' })
})

it('opens from a squad, and notices when it is gone', async () => {
  const { database, id, open, router } = setup()
  await router.navigate('/squads')
  open()
  fireEvent.click(await screen.findByRole('link', { name: 'Simulate Fire' }))
  await screen.findByRole('button', { name: 'Simulate' })
  expect(router.state.location.pathname).toBe(`/simulate/${id}`)
  act(() => {
    database.namedSquads.remove(id)
  })
  await waitFor(() => screen.getByText('This squad doesn’t exist any more.'))
  expect(screen.getByRole('link', { name: 'Squads' })).toBeTruthy()
})
