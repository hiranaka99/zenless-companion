import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { SandboxStorage } from '@zenless-companion/common/database'
import {
  allDiscSlotKeys,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import { DatabaseContext } from '@zenless-companion/zzz/db-ui'
import PageHome from '@zenless-companion/zzz/page-home'
import { createInstance } from 'i18next'
import { StrictMode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import charNames_gen from '../../../../libs/zzz/dm-localization/assets/locales/en/charNames_gen.json'
import page_home from '../../../../libs/zzz/localization/assets/locales/en/page_home.json'
import { testDatabaseContext } from '../../../../tools/testing/testDatabaseContext'

const i18n = createInstance()
beforeAll(async () => {
  await i18n.init({
    lng: 'en',
    interpolation: { escapeValue: false },
    resources: { en: { page_home, charNames_gen } },
  })
})

function home(database = new ZzzDatabase(1, new SandboxStorage())) {
  return (
    <StrictMode>
      <I18nextProvider i18n={i18n}>
        <DatabaseContext.Provider value={testDatabaseContext(database)}>
          <MemoryRouter>
            <PageHome />
          </MemoryRouter>
        </DatabaseContext.Provider>
      </I18nextProvider>
    </StrictMode>
  )
}

it('shares a pending release request and reuses the rendered notes on return', async () => {
  let respond!: (response: Response) => void
  const response = new Promise<Response>((resolve) => {
    respond = resolve
  })
  const fetchNotes = vi
    .fn(() => response)
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
  vi.stubGlobal('fetch', fetchNotes)
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })

  const failed = render(home())
  expect(await screen.findByText('Patch notes unavailable.')).toBeTruthy()
  failed.unmount()
  expect(fetchNotes).toHaveBeenCalledTimes(1)
  const first = render(home())
  expect(screen.getByText('Quick links')).toBeTruthy()
  expect(screen.getByText('Loading patch notes…')).toBeTruthy()
  first.unmount()
  const second = render(home())
  expect(fetchNotes).toHaveBeenCalledTimes(2)
  await act(async () => {
    respond(Response.json({ body: '~~Retired~~' }))
  })
  await act(() => vi.dynamicImportSettled())
  expect((await screen.findByText('Retired')).tagName).toBe('DEL')
  second.unmount()
  render(home())
  expect(await screen.findByText('Retired')).toBeTruthy()
  expect(fetchNotes).toHaveBeenCalledTimes(2)
})

const now = new Date(2026, 11, 28, 12).getTime()

function stubPage({ reducedMotion = false } = {}) {
  vi.useFakeTimers({ now })
  vi.stubGlobal('fetch', () => new Promise(() => {}))
  vi.stubGlobal('matchMedia', () => ({
    matches: reducedMotion,
    addEventListener() {},
    removeEventListener() {},
  }))
  onTestFinished(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
}

function addAgent(
  database: ZzzDatabase,
  key: CharacterKey,
  { geared = true, discLevel = 15 } = {}
) {
  database.chars.getOrCreate(key)
  if (!geared) return
  database.wengines.new({
    key: 'SteelCushion',
    level: 60,
    modification: 5,
    phase: 1,
    location: key,
    lock: false,
  })
  for (const slotKey of allDiscSlotKeys)
    database.discs.new({
      setKey: 'SwingJazz',
      slotKey,
      level: discLevel,
      rarity: 'S',
      mainStatKey: (
        {
          1: 'hp',
          2: 'atk',
          3: 'def',
          4: 'crit_',
          5: 'atk_',
          6: 'atk_',
        } as const
      )[slotKey],
      substats: [],
      location: key,
      lock: false,
      trash: false,
    })
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const shownAgent = () =>
  screen
    .getByRole('link', { name: /^Open (?!Pulls)/, hidden: false })
    .getAttribute('aria-label')
const portrait = (name: string) => screen.getByRole('radio', { name })

/** Anby was used last, Billy lacks everything and Rina is fully geared. */
function threeAgents() {
  const database = new ZzzDatabase(1, new SandboxStorage())
  addAgent(database, 'Rina')
  addAgent(database, 'Billy', { geared: false })
  addAgent(database, 'Anby')
  database.dbMeta.set({ optCharKey: 'Anby' })
  return database
}

it('introduces the import without Agents', () => {
  stubPage()
  render(home())
  expect(
    screen.getByRole('heading', { name: 'See what your Agents need' })
  ).toBeTruthy()
  expect(
    screen
      .getByRole('link', { name: 'Import your account' })
      .getAttribute('href')
  ).toBe('/settings')
  expect(
    screen
      .getAllByRole('link', { name: 'ZZZ-Fetcher' })
      .map((link) => link.getAttribute('href'))
  ).toEqual(Array(2).fill('https://github.com/hiranaka99/ZZZ-Fetcher'))
  expect(screen.queryByRole('radio')).toBeNull()
})

it('sums up the account and leaves out what it doesn’t know', () => {
  stubPage()
  const database = threeAgents()
  const seconds = now / 1000
  const view = render(home(database))
  const facts = within(screen.getByLabelText('What to do next'))
  expect(facts.getAllByRole('heading').map((h) => h.textContent)).toEqual([
    '1 Agent needs gear',
  ])
  expect(
    facts
      .getByRole('link', { name: 'Find a build for Billy' })
      .getAttribute('href')
  ).toBe('/optimize/Billy')
  view.unmount()

  database.accountData.receive({
    version: 1,
    updatedAt: seconds - 2 * 86_400,
    items: [
      { id: 100, count: 320 },
      { id: 111, count: 1 },
      { id: 501, count: 230, recoveredAt: seconds - 2 * 86_400 },
    ],
    channels: [
      {
        id: 2001,
        type: 2,
        scheduleId: 1,
        endsAt: seconds - 86_400,
        cost: [],
        featuredS: [],
        featuredA: [],
        pullsUntilS: 47,
        pullsUntilA: 3,
      },
    ],
  })
  render(home(database))
  const all = screen.getByLabelText('What to do next')
  expect(
    within(all)
      .getAllByRole('heading')
      .map((h) => h.textContent)
  ).toEqual([
    '1 Agent needs gear',
    '47 pulls to a sure S-Rank',
    'Battery is full',
  ])
  expect(all.textContent).toContain(
    'You can afford 3. The channel ended 1 day ago.'
  )
  expect(all.textContent).toMatch(/Since Dec 26, 1:00\sPM, if you haven’t/)
  expect(all.textContent).toContain('from data that is 2 days old')
})

it('names discs to level up once every Agent has gear', () => {
  stubPage()
  const database = new ZzzDatabase(1, new SandboxStorage())
  addAgent(database, 'Anby', { discLevel: 12 })
  addAgent(database, 'Rina')
  render(home(database))
  expect(
    screen.getByRole('heading', { name: '6 discs can be leveled up' })
  ).toBeTruthy()
  expect(screen.getByText(/Equipped by Anby\./)).toBeTruthy()
})

it('cycles through the Agents from the one used last', async () => {
  stubPage()
  render(home(threeAgents()))
  expect(
    screen.getAllByRole('radio').map((r) => r.getAttribute('aria-label'))
  ).toEqual(['Anby', 'Billy, needs gear', 'Rina'])
  expect(
    screen.getByText((_, element) =>
      Boolean(
        element?.tagName === 'P' &&
          element.textContent?.startsWith('2 of 3 Agents are at Lv. 60')
      )
    )
  ).toBeTruthy()
  expect(shownAgent()).toBe('Open Anby')
  await wait(9_900)
  expect(shownAgent()).toBe('Open Anby')
  await wait(200)
  expect(shownAgent()).toBe('Open Billy')
  expect(portrait('Billy, needs gear').getAttribute('aria-checked')).toBe(
    'true'
  )
  // React only sets the next timer once `act` is done.
  await wait(10_000)
  expect(shownAgent()).toBe('Open Rina')
  await wait(10_000)
  expect(shownAgent()).toBe('Open Anby')
})

it('waits while the Agent has the pointer or the focus, or the tab is hidden', async () => {
  stubPage()
  render(home(threeAgents()))
  const open = screen.getByRole('link', { name: 'Open Anby' })
  fireEvent.pointerEnter(open.closest('[data-slot=stage]')!)
  await wait(30_000)
  expect(shownAgent()).toBe('Open Anby')
  act(() => open.focus())
  fireEvent.pointerLeave(open.closest('[data-slot=stage]')!)
  await wait(30_000)
  expect(shownAgent()).toBe('Open Anby')

  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
  onTestFinished(() => hidden.mockRestore())
  act(() => {
    open.blur()
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await wait(30_000)
  expect(shownAgent()).toBe('Open Anby')
  hidden.mockReturnValue(false)
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await wait(10_000)
  expect(shownAgent()).toBe('Open Billy')
})

it('stops for the pause button and for a chosen Agent', async () => {
  stubPage()
  render(home(threeAgents()))
  fireEvent.click(screen.getByRole('button', { name: /^Pause/ }))
  await wait(30_000)
  expect(shownAgent()).toBe('Open Anby')
  fireEvent.click(screen.getByRole('button', { name: /^Play/ }))
  await wait(10_000)
  expect(shownAgent()).toBe('Open Billy')

  fireEvent.click(portrait('Rina'))
  expect(shownAgent()).toBe('Open Rina')
  expect(screen.getByRole('button', { name: /^Play/ })).toBeTruthy()
  // Choosing the shown Agent keeps them.
  fireEvent.click(portrait('Rina'))
  await wait(30_000)
  expect(shownAgent()).toBe('Open Rina')
  expect(portrait('Rina').getAttribute('aria-checked')).toBe('true')
})

it('only cycles on request with reduced motion', async () => {
  stubPage({ reducedMotion: true })
  render(home(threeAgents()))
  await wait(30_000)
  expect(shownAgent()).toBe('Open Anby')
  fireEvent.click(screen.getByRole('button', { name: /^Play/ }))
  await wait(10_000)
  expect(shownAgent()).toBe('Open Billy')
})

it('shows a single Agent without a pause button', () => {
  stubPage()
  const database = new ZzzDatabase(1, new SandboxStorage())
  addAgent(database, 'OrphieMagus')
  render(home(database))
  expect(screen.getByRole('heading', { name: 'Orphie & Magus' })).toBeTruthy()
  expect(screen.getAllByRole('radio')).toHaveLength(1)
  expect(screen.queryByRole('button', { name: /^(Pause|Play)/ })).toBeNull()
})
