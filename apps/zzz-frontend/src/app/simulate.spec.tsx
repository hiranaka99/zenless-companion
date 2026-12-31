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
import PageSquads from '@zenless-companion/zzz/page-squads'
import PageSimulate from '@zenless-companion/zzz/page-squads/simulate'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { SolverWorker } from '../../../../tools/testing/SolverWorker'
import { testDatabaseContext } from '../../../../tools/testing/testDatabaseContext'

const run = { timeout: 60000 }
const scrollIntoView = vi.fn()

beforeEach(() => {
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
  // Unmounting ends a simulation that is still running.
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
  screen.getByRole('radio', { name }).getAttribute('aria-checked')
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
  screen.getByText(/^Not very accurate yet: .* within 25%/)
  screen.getByRole('heading', { name: 'Rotation' })
  screen.getByText('The Bangboo’s own damage')
  fireEvent.click(button(/^Soldier 11/))
  const hits = within(
    await screen.findByRole('region', { name: /^Soldier 11/ })
  )
  expect(hits.getAllByRole('listitem').length).toBeGreaterThan(1)

  // It outlasts a visit to another page, with its settings.
  const before = damage()
  await act(() => router.navigate('/characters/Soldier11'))
  expect(screen.queryByRole('status')).toBeNull()
  await act(() => router.navigate(`/simulate/${id}`))
  await screen.findByRole('heading', { name: 'Damage by Agent' })
  expect(damage()).toBe(before)
  expect(isChosen('1 min')).toBe('true')
  expect(isChosen('Quick')).toBe('true')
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
  expect(isChosen('Quick')).toBe('true')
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
  const { open } = setup()
  open()
  fireEvent.click(await screen.findByRole('button', { name: 'Simulate' }))
  await screen.findByText(/^Rotation \d+ of 120$/, undefined, run)
  click('Cancel')
  expect(button('Simulate')).toBeTruthy()
  expect(screen.queryByRole('status')).toBeNull()

  choose('1 min')
  click('Simulate')
  await screen.findByText(/^Rotation \d+ of 120$/, undefined, run)
  click('Use the best so far')
  screen.getByText('Checking the best rotations…')
  await screen.findByRole('heading', { name: 'Damage by Agent' }, run)
  expect(damage()).toMatch(/in 1:00/)
  expect(button('Simulate again')).toBeTruthy()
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
