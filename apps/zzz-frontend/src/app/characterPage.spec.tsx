import { act, fireEvent, screen, within } from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import {
  agentLink,
  agentPage,
  backToRoster,
  renderPage,
} from './characterTestUtils'

function database() {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  for (const key of ['Anby', 'Billy', 'Nicole'] as const)
    db.chars.getOrCreate(key)
  db.displayCharacter.set({ sortType: 'name', ascending: true })
  return db
}

it('opens an Agent as a page that back and forward go through', async () => {
  const { router } = renderPage(database())
  fireEvent.click(agentLink('Billy'))
  expect(router.state.location.pathname).toBe('/characters/Billy')
  const heading = await agentPage('Billy')
  expect(document.activeElement).toBe(heading)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByRole('textbox')).toBeNull()
  await act(async () => router.navigate(-1))
  expect(document.activeElement).toBe(agentLink('Billy'))
  await act(async () => router.navigate(1))
  expect(await agentPage('Billy')).toBeTruthy()
})

it('goes to the previous and next Agent in the order of the roster', async () => {
  const { router } = renderPage(database(), { route: '/characters/Anby' })
  const others = within(
    await screen.findByRole('navigation', { name: 'Other Agents' })
  )
  expect(
    others.getByRole('link', { name: 'Previous Agent: Nicole' })
  ).toBeTruthy()
  const next = others.getByRole('link', { name: 'Next Agent: Billy' })
  act(() => next.focus())
  await act(async () => {
    fireEvent.click(next)
  })
  expect(await agentPage('Billy')).toBeTruthy()
  expect(document.activeElement).toBe(
    others.getByRole('link', { name: 'Next Agent: Nicole' })
  )
  expect(router.state.location.pathname).toBe('/characters/Billy')
  await act(async () => router.navigate(-1))
  expect(await agentPage('Anby')).toBeTruthy()
})

it('only goes through the Agents that the search shows', async () => {
  const db = database()
  db.chars.getOrCreate('StarlightBilly')
  renderPage(db)
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'billy' } })
  fireEvent.click(agentLink('Billy'))
  await agentPage('Billy')
  for (const direction of ['Previous', 'Next'])
    expect(
      screen.getByRole('link', {
        name: `${direction} Agent: Starlight - Billy`,
      })
    ).toBeTruthy()
  await backToRoster()
  expect(screen.getByRole('textbox')).toHaveProperty('value', 'billy')
})

it('offers no other Agents if there is only one', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  db.chars.getOrCreate('Anby')
  renderPage(db, { route: '/characters/Anby' })
  await agentPage('Anby')
  expect(screen.queryByRole('navigation')).toBeNull()
  expect(
    screen
      .getByRole('link', { name: 'Open Anby in Optimize' })
      .getAttribute('href')
  ).toBe('/optimize/Anby')
})

it('returns to the place in the roster that it was left at', async () => {
  renderPage(database())
  const scrollTo = vi
    .spyOn(window, 'scrollTo')
    .mockImplementation((options) => {
      window.scrollY = (options as ScrollToOptions).top!
    })
  onTestFinished(() => {
    window.scrollY = 0
    scrollTo.mockRestore()
  })
  window.scrollY = 700
  fireEvent.click(agentLink('Billy'))
  await agentPage('Billy')
  expect(window.scrollY).toBe(0)
  await backToRoster()
  expect(window.scrollY).toBe(700)
})

it('drops a typed level instead of giving it to the next Agent', async () => {
  const db = database()
  const { router } = renderPage(db, { route: '/characters/Anby' })
  await agentPage('Anby')
  await act(async () => router.navigate('/characters/Billy'))
  const level = () => screen.getByRole('spinbutton', { name: 'Level' })
  const before = db.chars.get('Anby')!.level
  act(() => level().focus())
  fireEvent.change(level(), { target: { value: '42' } })
  await act(async () => router.navigate(-1))
  expect(await agentPage('Anby')).toBeTruthy()
  expect(level()).toHaveProperty('value', String(before))
  fireEvent.blur(level())
  expect(db.chars.get('Anby')?.level).toBe(before)
})
