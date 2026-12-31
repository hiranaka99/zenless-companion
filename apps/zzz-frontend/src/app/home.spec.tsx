import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { SandboxStorage } from '@zenless-companion/common/database'
import {
  allDiscSlotKeys,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import {
  DatabaseContext,
  LiveImportProvider,
} from '@zenless-companion/zzz/db-ui'
import PageHome from '@zenless-companion/zzz/page-home'
import PagePlan from '@zenless-companion/zzz/page-plan'
import { createInstance } from 'i18next'
import { StrictMode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import charNames_gen from '../../../../libs/zzz/dm-localization/assets/locales/en/charNames_gen.json'
import page_home from '../../../../libs/zzz/localization/assets/locales/en/page_home.json'
import page_plan from '../../../../libs/zzz/localization/assets/locales/en/page_plan.json'
import { testDatabaseContext } from '../../../../tools/testing/testDatabaseContext'

const i18n = createInstance()
beforeAll(async () => {
  await i18n.init({
    lng: 'en',
    interpolation: { escapeValue: false },
    resources: { en: { page_home, page_plan, charNames_gen } },
  })
})

function home(
  database = new ZzzDatabase(1, new SandboxStorage()),
  page = <PageHome />
) {
  return (
    <StrictMode>
      <I18nextProvider i18n={i18n}>
        <DatabaseContext.Provider value={testDatabaseContext(database)}>
          <MemoryRouter>{page}</MemoryRouter>
        </DatabaseContext.Provider>
      </I18nextProvider>
    </StrictMode>
  )
}

it('defers release notes until nearby, shares pending requests and reuses the notes on return', async () => {
  let respond!: (response: Response) => void
  const response = new Promise<Response>((resolve) => {
    respond = resolve
  })
  const fetchNotes = vi
    .fn(() => response)
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
  vi.stubGlobal('fetch', fetchNotes)
  let nearNotes!: () => void
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(
        private callback: (entries: { isIntersecting: boolean }[]) => void
      ) {}
      observe() {
        this.callback([{ isIntersecting: false }])
        nearNotes = () => this.callback([{ isIntersecting: true }])
      }
      disconnect() {}
    }
  )
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })

  const failed = render(home())
  expect(fetchNotes).not.toHaveBeenCalled()
  act(nearNotes)
  expect(await screen.findByText('Patch notes unavailable.')).toBeTruthy()
  failed.unmount()
  expect(fetchNotes).toHaveBeenCalledTimes(1)
  const first = render(home())
  act(nearNotes)
  expect(screen.getByText('Quick links')).toBeTruthy()
  expect(screen.getByText('Loading patch notes…')).toBeTruthy()
  first.unmount()
  const second = render(home())
  act(nearNotes)
  expect(fetchNotes).toHaveBeenCalledTimes(2)
  await act(async () => {
    respond(Response.json({ body: '~~Retired~~' }))
  })
  await act(() => vi.dynamicImportSettled())
  expect((await screen.findByText('Retired')).tagName).toBe('DEL')
  second.unmount()
  render(home())
  act(nearNotes)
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
  if (geared)
    database.wengines.new({
      key: 'SteelCushion',
      level: 60,
      modification: 5,
      phase: 1,
      location: key,
      lock: false,
    })
  for (const slotKey of geared ? allDiscSlotKeys : (['1'] as const))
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

/** Anby was used last, Billy has a single disc and Rina is fully geared. */
function threeAgents() {
  const database = new ZzzDatabase(1, new SandboxStorage())
  addAgent(database, 'Rina')
  addAgent(database, 'Billy', { geared: false })
  addAgent(database, 'Anby')
  database.dbMeta.set({ optCharKey: 'Anby' })
  return database
}

it('offers import and the demo without Agents', () => {
  stubPage()
  render(home())
  expect(
    screen.getByRole('heading', { name: 'See what your Agents need' })
  ).toBeTruthy()
  expect(
    screen
      .getByRole('link', { name: 'All-in-one Companion app for Windows' })
      .getAttribute('href')
  ).toContain('/docs/user-guide.md#companion-for-windows')
  expect(
    screen
      .getByRole('link', { name: 'Import your account' })
      .getAttribute('href')
  ).toBe('/settings')
  expect(
    screen
      .getAllByRole('link', { name: /^ZZZ-Fetcher/ })
      .map((link) => link.getAttribute('href'))
  ).toEqual(Array(2).fill('https://github.com/hiranaka99/ZZZ-Fetcher'))
  expect(
    screen.getByRole('link', { name: 'Try demo account' }).getAttribute('href')
  ).toBe('?demo')
  expect(screen.queryByRole('radio')).toBeNull()
})

it('does not offer the Windows app inside it', () => {
  stubPage()
  vi.stubGlobal('__COMPANION_GAME_SYNC__', true)
  render(home())
  expect(
    screen.queryByRole('link', { name: 'All-in-one Companion app for Windows' })
  ).toBeNull()
})

it('links to Game sync even before it is turned on in Companion', () => {
  stubPage()
  render(
    home(
      undefined,
      <LiveImportProvider
        source={{
          kind: 'managed',
          session: '1',
          transport: { origin: 'https://managed.invalid', open: vi.fn() },
          syncing: false,
        }}
      >
        <PageHome />
      </LiveImportProvider>
    )
  )
  expect(
    screen.getByRole('link', { name: 'Game sync' }).getAttribute('href')
  ).toBe('/settings')
  expect(
    screen.queryByRole('link', { name: 'ZZZ-Fetcher for Windows' })
  ).toBeNull()
  expect(
    screen
      .getByRole('link', { name: 'Add Agents manually' })
      .getAttribute('href')
  ).toBe('/characters')
})

it('opens Ko-fi separately without sending the referring page', () => {
  stubPage()
  render(home(threeAgents()))
  const link = screen.getByRole('link', {
    name: 'Buy Hiranaka a coffee on Ko-fi',
  })
  expect(link.getAttribute('href')).toBe('https://ko-fi.com/hiranaka')
  expect(link.getAttribute('target')).toBe('_blank')
  expect(link.getAttribute('rel')).toContain('noreferrer')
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
      .getByRole('link', { name: 'Choose a W-Engine for Billy' })
      .getAttribute('href')
  ).toBe('/characters/Billy')
  // The link alone names the only Agent.
  expect(facts.queryByText(/Billy\./)).toBeNull()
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

it('says only that the Battery is full if it was read that way', () => {
  stubPage()
  const database = threeAgents()
  database.accountData.receive({
    version: 1,
    updatedAt: now / 1000,
    items: [{ id: 501, count: 240, recoveredAt: now / 1000 }],
  })
  render(home(database))
  const battery = screen.getByRole('heading', { name: 'Battery is full' })
  expect(battery.parentElement?.textContent).toBe('Battery is full')
})

/** Anby lacks one step of a skill: 10 chips of the highest rank. */
function planAnby(
  items?: { id: number; count: number; recoveredAt?: number }[]
) {
  const database = new ZzzDatabase(1, new SandboxStorage())
  addAgent(database, 'Anby')
  const levels = {
    level: 60,
    promotion: 5,
    core: 6,
    basic: 9,
    dodge: 9,
    assist: 9,
    special: 9,
    chain: 9,
  } as const
  database.chars.set('Anby', levels)
  database.plans.put({ agent: 'Anby', ...levels, basic: 10 })
  if (items)
    database.accountData.receive({ version: 1, updatedAt: now / 1000, items })
  return database
}
const denny = { id: 10, count: 1_000_000 }
const charge = (count: number) => ({
  id: 501,
  count,
  recoveredAt: now / 1000,
})
async function farmFact(database: ZzzDatabase, time = now) {
  stubPage()
  vi.setSystemTime(time)
  render(home(database))
  await act(() => vi.dynamicImportSettled())
  return screen.getByLabelText('What to do next')
}

const batteries = (count: number) => ({ id: 502, count })
const include = () =>
  screen.getByRole<HTMLInputElement>('spinbutton', {
    name: 'Ether Batteries to include',
  })

it('shows known reserves without a charge reading or plans', () => {
  stubPage()
  const database = threeAgents()
  render(home(database))
  expect(screen.queryByText(/Ether Batteries/)).toBeNull()
  const receive = (items: { id: number; count: number }[]) =>
    act(() => {
      database.accountData.receive({ version: 1, items })
    })
  receive([batteries(6)])
  expect(
    screen.getByText('6 Ether Batteries in reserve (360 Battery Charge).')
  ).toBeTruthy()
  expect(screen.queryByRole('spinbutton')).toBeNull()
  receive([batteries(1)])
  expect(
    screen.getByText('1 Ether Battery in reserve (60 Battery Charge).')
  ).toBeTruthy()
  receive([])
  expect(screen.queryByText(/Ether Batteries/)).toBeNull()
})

it('shares a one-time choice between Home and Plan without changing charge or inventory', async () => {
  const evening = now + 11 * 3600_000
  const database = planAnby([
    denny,
    { ...charge(1), recoveredAt: evening / 1000 },
    batteries(6),
  ])
  stubPage()
  vi.setSystemTime(evening)
  const view = render(home(database))
  await act(() => vi.dynamicImportSettled())
  expect(include().value).toBe('0')
  expect(screen.getByText(/Too little Battery Charge/)).toBeTruthy()
  fireEvent.change(include(), { target: { value: '1' } })
  expect(screen.getByText(/Up to 71 Battery Charge by midnight/)).toBeTruthy()
  expect(screen.getByText('60 Battery today · 10 needed')).toBeTruthy()
  expect(screen.getByText('1 of 240 now.')).toBeTruthy()
  // The input already tells how many the player owns.
  expect(screen.getByText(/^6 owned/)).toBeTruthy()
  expect(screen.queryByText(/in reserve/)).toBeNull()

  view.rerender(home(database, <PagePlan />))
  expect(include().value).toBe('1')
  expect(screen.getByText('1 day of recovery')).toBeTruthy()
  fireEvent.change(include(), { target: { value: '2' } })
  expect(screen.getByText('0 days of recovery')).toBeTruthy()
  expect(screen.getByText('100–120 Battery Charge')).toBeTruthy()

  view.rerender(home(database))
  expect(include().value).toBe('2')
  expect(screen.getByText(/Up to 131 Battery Charge by midnight/)).toBeTruthy()
  fireEvent.change(include(), { target: { value: '0' } })
  expect(screen.getByText(/Too little Battery Charge/)).toBeTruthy()
})

it('keeps the daily recovery assumption separate when only reserves are known', async () => {
  const database = planAnby([denny, batteries(6)])
  const facts = await farmFact(database)
  expect(facts.textContent).toContain(
    'Battery Charge unknown · Estimate 240 per day'
  )
  fireEvent.change(include(), { target: { value: '2' } })
  expect(facts.textContent).toContain(
    'Estimated 360 Battery Charge today · 240 from recovery'
  )
  expect(facts.textContent).not.toContain('Battery full')
})

it('counts spent batteries only as current charge when Live Import updates the items', async () => {
  const database = planAnby([denny, charge(30), batteries(6)])
  const facts = await farmFact(database)
  const receive = (items?: { id: number; count: number }[]) =>
    act(() => {
      const data = { version: 1, updatedAt: now / 1000 + 1, items }
      database.accountData.receive(data, {
        verifiedAgents: true,
        accumulated: data,
      })
    })
  fireEvent.change(include(), { target: { value: '9' } })
  expect(include().value).toBe('6')
  expect(facts.textContent).toContain('Up to 510 Battery Charge by midnight.')
  receive()
  expect(include().value).toBe('6')
  receive([denny, charge(90), batteries(5)])
  expect(include().value).toBe('5')
  expect(facts.textContent).toContain('Up to 510 Battery Charge by midnight.')
  fireEvent.change(include(), { target: { value: '2' } })
  receive([denny, charge(150), batteries(4)])
  expect(include().value).toBe('1')
  expect(facts.textContent).toContain('Up to 330 Battery Charge by midnight.')
  receive([denny, charge(150), batteries(0)])
  expect(screen.queryByRole('spinbutton')).toBeNull()
  expect(facts.textContent).toContain('Up to 270 Battery Charge by midnight.')
  receive([denny, charge(150), batteries(6)])
  expect(include().value).toBe('0')
  // Without anything left to farm, the reserve moves back to the Battery.
  receive([denny, charge(150), batteries(6), { id: 100133, count: 10 }])
  expect(screen.queryByRole('spinbutton')).toBeNull()
  expect(facts.textContent).toContain('6 Ether Batteries in reserve')
})

it('says what to farm today for the Agents in Plan', async () => {
  const facts = await farmFact(planAnby([denny, charge(60)]))
  expect(within(facts).getAllByRole('heading')[0].textContent).toBe(
    'Farm for Anby today'
  )
  // 60 now and 120 until midnight.
  expect(facts.textContent).toContain('Up to 180 Battery Charge by midnight.')
  const tasks = within(
    within(facts).getByRole('list', { name: 'To farm today' })
  )
  // 90 of the lowest rank, at least 15 for each card of 20.
  expect(tasks.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
    'Specialized Shock Chip120 BatteryAgent Skill · Anby10 needed',
  ])
  expect(
    within(facts).getByRole('link', { name: 'Open Plan' }).getAttribute('href')
  ).toBe('/plan')
})

it('shows the full cost separately from the runs that fit before midnight', async () => {
  const evening = now + 9 * 3600_000
  const database = planAnby([
    denny,
    { ...charge(60), recoveredAt: evening / 1000 },
  ])
  const facts = await farmFact(database, evening)
  expect(facts.textContent).toContain('Up to 90 Battery Charge by midnight.')
  const list = within(facts).getByRole('list', { name: 'To farm today' })
  expect(within(list).getByText('120 Battery total')).toBeTruthy()
  expect(within(list).getByText('80 Battery today · 10 needed')).toBeTruthy()
})

it('gives the cost of the next step when no run fits today', async () => {
  const evening = now + 11 * 3600_000
  const database = planAnby([
    denny,
    { ...charge(1), recoveredAt: evening / 1000 },
  ])
  const facts = await farmFact(database, evening)
  expect(facts.textContent).toContain(
    'Next is Specialized Shock Chip for Anby (120 Battery total).'
  )
})

it('shows farming before an Agent joins the roster', async () => {
  const database = new ZzzDatabase(1, new SandboxStorage())
  database.plans.put(planAnby().plans.get().plans[0])
  const facts = await farmFact(database)
  expect(
    within(facts).getByRole('list', { name: 'To farm today' })
  ).toBeTruthy()
})

it('tracks the Notorious Hunts of the week by hand', async () => {
  const database = planAnby([denny, charge(60)])
  database.dbMeta.set({ server: 'europe' })
  database.plans.put({ ...database.plans.get().plans[0], core: 6 })
  database.chars.set('Anby', { core: 5 })
  const facts = await farmFact(database)
  const hunts = within(facts).getByRole('region', {
    name: 'Notorious Hunt this week',
  })
  const tick = (fight: number) =>
    fireEvent.click(
      within(hunts).getByRole('checkbox', { name: `Fight ${fight}` })
    )
  const checked = () =>
    within(hunts)
      .getAllByRole('checkbox')
      .map((box) => box.getAttribute('aria-checked') === 'true')
  expect(hunts.textContent).toContain('Not tracked yet')
  expect(facts.textContent).toContain('3 fights')

  tick(2)
  expect(checked()).toEqual([true, true, false])
  expect(hunts.textContent).not.toContain('Not tracked yet')
  expect(facts.textContent).toContain('1 fight')
  tick(3)
  expect(checked()).toEqual([true, true, true])
  expect(within(facts).queryByText('Ferocious Grip')).toBeNull()
  // It survives a reload, and the next week starts over.
  const { hunts: stored } = new ZzzDatabase(1, database.storage).dbMeta.get()
  expect(stored?.done).toBe(3)
  await wait(stored!.resetsAt * 1000 - Date.now() + 60_000)
  expect(checked()).toEqual([false, false, false])
})

it('counts a whole day while the Battery and the items are unknown', async () => {
  const facts = await farmFact(planAnby())
  expect(facts.textContent).toContain('Estimate 240 per day')
  expect(facts.textContent).toContain('Inventory unknown')
})

it('names materials without a Battery cost once for all plans', async () => {
  const database = planAnby([denny])
  for (const agent of ['Anby', 'Ellen'] as const) {
    const plan = { ...database.plans.get().plans[0], agent, basic: 12 } as const
    database.chars.set(agent, { ...plan, basic: 11 })
    database.plans.put(plan)
  }
  const facts = await farmFact(database)
  expect(within(facts).getAllByText(/No verified Battery cost/)).toHaveLength(1)
  expect(
    within(facts).getByText(/^No verified Battery cost for Hamster Cage Pass/)
  ).toBeTruthy()
})

it('says when a plan has every material', async () => {
  const facts = await farmFact(planAnby([denny, { id: 100133, count: 10 }]))
  expect(
    within(facts).getByRole('heading', {
      name: 'You have everything for your plans',
    })
  ).toBeTruthy()
  expect(facts.textContent).toContain('Upgrade Anby in the game.')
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

const headings = () =>
  within(screen.getByLabelText('What to do next'))
    .getAllByRole('heading')
    .map((h) => h.textContent)

it('leads with a channel about to end, then a full Battery, and gives the lead the button', () => {
  stubPage()
  const database = threeAgents()
  const seconds = now / 1000
  const receive = (count: number, endsAt: number) =>
    act(() => {
      database.accountData.receive({
        version: 1,
        updatedAt: seconds,
        items: [
          { id: 111, count: 1 },
          { id: 501, count, recoveredAt: seconds },
        ],
        channels: [
          {
            id: 2001,
            type: 2,
            scheduleId: 1,
            endsAt,
            cost: [],
            featuredS: [],
            featuredA: [],
            pullsUntilS: 47,
            pullsUntilA: 3,
          },
        ],
      })
    })
  render(home(database))
  const isButton = (name: string) =>
    screen.getByRole('link', { name }).dataset['slot'] === 'button'
  const gear = '1 Agent needs gear'
  const pulls = '47 pulls to a sure S-Rank'
  receive(30, seconds + 5 * 86_400)
  expect(headings()[0]).toBe(gear)
  expect(isButton('Choose a W-Engine for Billy')).toBe(true)
  expect(isButton('Open Pulls')).toBe(false)
  receive(240, seconds + 5 * 86_400)
  expect(headings()).toEqual(['Battery is full', gear, pulls])
  receive(240, seconds + 86_400)
  expect(headings()).toEqual([pulls, gear, 'Battery is full'])
  expect(isButton('Open Pulls')).toBe(true)
  expect(isButton('Choose a W-Engine for Billy')).toBe(false)

  // Nothing moves away from a player who is using it.
  act(() => screen.getByRole('link', { name: 'Open Pulls' }).focus())
  receive(240, seconds + 5 * 86_400)
  expect(headings()[0]).toBe(pulls)
  act(() => screen.getByRole('link', { name: 'Open Pulls' }).blur())
  expect(headings()[0]).toBe('Battery is full')
})

it('leaves gear out while there is something to farm', async () => {
  const database = planAnby([denny, charge(60)])
  addAgent(database, 'Billy', { geared: false })
  await farmFact(database)
  expect(headings()).not.toContain('2 Agents need gear')
  expect(screen.queryByText(/need gear/)).toBeNull()
  expect(portrait('Billy, needs gear')).toBeTruthy()
})

it('shows gear below the upgrades that are ready', async () => {
  const database = planAnby([denny, { id: 100133, count: 10 }])
  addAgent(database, 'Billy', { geared: false })
  await farmFact(database)
  expect(headings().slice(0, 2)).toEqual([
    'You have everything for your plans',
    '1 Agent needs gear',
  ])
})

it('asks for the gear of a benched Agent only if they are new or nobody has gear', () => {
  stubPage()
  const database = new ZzzDatabase(1, new SandboxStorage())
  database.chars.getOrCreate('Billy')
  render(home(database))
  expect(headings()).toEqual(['1 Agent needs gear'])
  act(() => addAgent(database, 'Anby'))
  expect(headings()).toEqual(['The Agent you’re building is fully geared'])
  expect(portrait('Billy')).toBeTruthy()

  const obtain = (obtainedAt: number) =>
    act(() => {
      database.accountData.receive({
        version: 1,
        agents: [{ id: 1081, obtainedAt }],
      })
    })
  obtain(now / 1000 - 15 * 86_400)
  expect(portrait('Billy')).toBeTruthy()
  act(() => database.accountData.set({ agents: [] }))
  obtain(now / 1000 - 3 * 86_400)
  expect(headings()).toEqual(['1 Agent needs gear'])
  expect(portrait('Billy, needs gear')).toBeTruthy()
  act(() => database.dbMeta.setBuilding('Billy', false))
  expect(headings()).toEqual(['The Agent you’re building is fully geared'])
  expect(portrait('Billy')).toBeTruthy()
})

it('leads to the piece that an Agent is missing', () => {
  stubPage()
  const database = new ZzzDatabase(1, new SandboxStorage())
  addAgent(database, 'Anby')
  render(home(database))
  const link = (name: string) =>
    screen.getByRole('link', { name }).getAttribute('href')
  const { equippedDiscs, equippedWengine } = database.chars.get('Anby')!
  act(() => database.discs.set(equippedDiscs['1']!, { location: '' }))
  expect(link('Find a build for Anby')).toBe('/optimize/Anby')
  // Optimize can't search without a W-Engine.
  act(() => database.wengines.set(equippedWengine!, { location: '' }))
  expect(link('Choose a W-Engine for Anby')).toBe('/characters/Anby')
})

it('leads with gear while the Battery is too low to farm', async () => {
  const evening = now + 11 * 3600_000
  const database = planAnby([
    denny,
    { ...charge(1), recoveredAt: evening / 1000 },
  ])
  addAgent(database, 'Billy', { geared: false })
  await farmFact(database, evening)
  expect(headings().slice(0, 2)).toEqual([
    '1 Agent needs gear',
    'Nothing left to farm today',
  ])
})

it('refreshes the age of account data on returning to the tab', () => {
  stubPage()
  const database = threeAgents()
  database.accountData.receive({
    version: 1,
    updatedAt: now / 1000,
    items: [{ id: 501, count: 230, recoveredAt: now / 1000 }],
  })
  render(home(database))
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
  onTestFinished(() => hidden.mockRestore())
  vi.setSystemTime(now + 2 * 60 * 60 * 1000)
  fireEvent(document, new Event('visibilitychange'))
  expect(screen.queryByText(/from data that is/)).toBeNull()
  hidden.mockReturnValue(false)
  fireEvent(document, new Event('visibilitychange'))
  screen.getByText(/from data that is 2 hours old/)
})

it('cycles through the Agents from the one used last', async () => {
  stubPage()
  render(home(threeAgents()))
  expect(
    screen.getAllByRole('radio').map((r) => r.getAttribute('aria-label'))
  ).toEqual(['Anby', 'Billy, needs gear', 'Rina'])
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
