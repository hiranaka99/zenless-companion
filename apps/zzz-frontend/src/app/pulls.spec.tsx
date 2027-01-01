import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { DBLocalStorage } from '@zenless-companion/common/database'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import {
  DatabaseProvider,
  useDatabaseContext,
} from '@zenless-companion/zzz/db-ui'
import PagePulls from '@zenless-companion/zzz/page-pulls'
import { MemoryRouter, useLocation } from 'react-router-dom'

const now = Math.floor(Date.now() / 1000)
const day = 86_400
const [LYCAON, ELLEN, GRACE] = [1141, 1191, 1181]

beforeAll(() => {
  // Radix Select scrolls to the chosen option, which jsdom can't.
  Element.prototype.scrollIntoView ??= () => {}
})
afterEach(() => localStorage.clear())

let nextId = 0
/** From old to new, one a minute. A number is that many B-Ranks. */
function pulls(channelType: number, ...parts: (number | { s: number })[]) {
  const items = parts.flatMap((part) =>
    typeof part === 'number'
      ? Array.from({ length: part }, () => ({ itemId: 12001, rank: 2 }))
      : { itemId: part.s, rank: 4 }
  )
  return items.map((item, i) => ({
    ...item,
    id: String(++nextId),
    channelType,
    time: now - day + i * 60,
  }))
}
const channel = (type: number, tape: number, changes = {}) => ({
  id: type * 1000 + 1,
  type,
  scheduleId: type,
  cost: [{ itemId: tape, count: 1 }],
  featuredS: [] as number[],
  featuredA: [],
  pullsUntilS: 47,
  pullsUntilA: 3,
  ...changes,
})
const exclusive = (changes = {}) =>
  channel(2, 111, {
    startsAt: now - 9 * day,
    endsAt: now + 6.5 * day,
    featuredS: [ELLEN],
    ...changes,
  })
const items = [
  { id: 100, count: 3520 },
  { id: 111, count: 9 },
  { id: 112, count: 21 },
]
const history = (list: ReturnType<typeof pulls>) => ({
  channels: [{ type: 2, readAt: now }],
  pulls: list,
})

let address: string
function Address() {
  const { pathname, search } = useLocation()
  address = pathname + search
  return null
}
let database: ZzzDatabase
function Page() {
  database = useDatabaseContext().database
  return <PagePulls />
}
function openPage(accountData?: object, address = '/pulls') {
  if (accountData)
    new ZzzDatabase(1, new DBLocalStorage(localStorage)).accountData.receive({
      version: 1,
      updatedAt: now,
      ...accountData,
    })
  render(
    <MemoryRouter initialEntries={[address]}>
      <DatabaseProvider>
        <Page />
        <Address />
      </DatabaseProvider>
    </MemoryRouter>
  )
}
const region = (name: string) => screen.getByRole('region', { name })
/** What a tab shows. Opens it first. */
function panel(name: string) {
  const tab = screen.getByRole('tab', { name })
  if (tab.ariaSelected !== 'true') fireEvent.mouseDown(tab)
  return screen.getByRole('tabpanel', { name })
}
const openRow = (name: string) =>
  within(panel('Open channels')).getByText(name).closest('li')!
const counts = (name: string) =>
  within(within(panel('S-Rank history')).getByRole('list', { name }))
    .getAllByRole('listitem')
    .map((item) => item.firstChild?.textContent)
const rows = () =>
  within(screen.getByRole('table')).getAllByRole('row').slice(1)
const headers = () =>
  screen.getAllByRole('columnheader').map((header) => header.textContent)
async function choose(filter: string, option: string) {
  fireEvent.keyDown(screen.getByRole('combobox', { name: filter }), {
    key: 'Enter',
  })
  fireEvent.keyDown(await screen.findByRole('option', { name: option }), {
    key: 'Enter',
  })
  await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
}

it('links to Settings and Fetcher when there is no pull data', () => {
  openPage()
  expect(screen.getByText('No pull data yet')).toBeTruthy()
  expect(
    screen.getByRole('link', { name: 'Open Settings' }).getAttribute('href')
  ).toBe('/settings')
  expect(
    screen.getByRole('link', { name: 'Get ZZZ-Fetcher' }).getAttribute('href')
  ).toBe('https://github.com/hiranaka99/ZZZ-Fetcher')
  expect(screen.queryByRole('tab')).toBeNull()
})

it('shows the guarantees of open channels and what the player can afford', () => {
  openPage({
    items,
    channels: [
      channel(5, 112, {
        selectedBangboo: 54001,
        pullsUntilS: 21,
        endsAt: now + 26_665 * day,
      }),
      exclusive({ pullsUntilA: 1 }),
      channel(3, 111, { featuredS: [14999], endsAt: now - 5 }),
      channel(1, 110, { endsAt: now + 26_666 * day }),
    ],
  })
  const agent = openRow('Exclusive Channel')
  for (const text of [
    'Featured: Ellen',
    'Ends in 6 days',
    'Sure A-Rank or higher in 1 pull',
    'You can afford 31',
  ])
    expect(within(agent).getByText(text)).toBeTruthy()
  expect(agent.textContent).toContain('You can afford 31 · 16 short')
  expect(agent.textContent).toContain('47 pulls to a sure S-Rank')
  const bangboo = openRow('Bangboo Channel')
  for (const text of [
    'Selected: Sharkboo',
    'Always open',
    'You can afford 21',
    'Enough',
  ])
    expect(within(bangboo).getByText(text)).toBeTruthy()
  // The balance stands once above the channels.
  expect(
    screen.getAllByText(/Polychromes|Tape|Boopon/).map((p) => p.textContent)
  ).toEqual([
    '9 Encrypted Master Tapes, 21 Boopons, 0 Master Tapes, and 3,520 Polychromes',
  ])
  expect(bangboo.querySelector('img')?.src).toContain('Boopon')
  const engine = openRow('W-Engine Channel')
  expect(within(engine).getByText('Featured: Unknown W-Engine')).toBeTruthy()
  expect(within(engine).getByText(/^Ended/)).toBeTruthy()
  const stable = openRow('Stable Channel')
  expect(within(stable).getByText('Always open')).toBeTruthy()
  expect(stable.querySelector('img')?.src).toContain('MasterTape')
  // Missing history is distinct from an empty import.
  expect(panel('S-Rank history').textContent).toContain(
    'No pull history imported'
  )
  expect(panel('All pulls').textContent).toContain('No pull history imported')
  expect(screen.queryByRole('table')).toBeNull()
})

it('groups channels of a type that share their counts', () => {
  const ending = (days: number, changes: object) =>
    exclusive({ endsAt: now + (days + 0.5) * day, ...changes })
  openPage({
    items,
    channels: [
      ending(6, { id: 1 }),
      ending(6, { id: 2, featuredS: [LYCAON] }),
      // These have a count or an end of their own.
      ending(6, { id: 3, featuredS: [GRACE], pullsUntilA: 2 }),
      ending(-1, { id: 4 }),
      ending(-2, { id: 7, featuredS: [LYCAON] }),
      channel(3, 111, { id: 5, featuredS: [14102], endsAt: now + 1.5 * day }),
      channel(3, 111, { id: 6, featuredS: [14104], endsAt: now + 9.5 * day }),
    ],
  })
  const left = within(panel('Open channels'))
    .getAllByRole('listitem')
    .map((row) =>
      Array.from(row.firstElementChild!.querySelectorAll('h2, p')).map(
        (line) => line.textContent
      )
    )
  expect(left).toEqual([
    [
      'Exclusive Channel',
      'Featured: Ellen',
      'Ends in 6 days',
      'Featured: Lycaon',
      'Ends in 6 days',
    ],
    ['Exclusive Channel', 'Featured: Grace', 'Ends in 6 days'],
    [
      'Exclusive Channel',
      'Featured: Ellen',
      'Featured: Lycaon',
      expect.stringMatching(/^Ended/),
    ],
    [
      'W-Engine Channel',
      'Featured: Steel Cushion',
      'Ends in 1 day',
      'Featured: The Brimstone',
      'Ends in 9 days',
    ],
  ])
})

it('leaves out what the player can afford if the items are unknown', () => {
  openPage({ channels: [exclusive()] })
  expect(openRow('Exclusive Channel').textContent).not.toContain('afford')
  expect(screen.queryByText(/Polychromes/)).toBeNull()
})

it.each([
  ['wasn’t featured', LYCAON, 71, true],
  ['was featured', ELLEN, 71, false],
  ['may not be the last one', LYCAON, 70, false],
])(
  'claims a sure featured S-Rank only with proof: the last one %s',
  (_, last, pullsUntilS, proven) => {
    openPage({
      channels: [exclusive({ pullsUntilS })],
      pullHistory: history(pulls(2, 5, { s: last }, 19)),
    })
    const claim = within(openRow('Exclusive Channel')).queryByText(
      /Featured S-Rank guaranteed/
    )
    expect(!!claim).toBe(proven)
    if (proven) expect(claim?.textContent).toContain('Lycaon')
  }
)

it('lists the pulls that each S-Rank took, with averages', () => {
  openPage({
    pullHistory: history([
      ...pulls(2, 42, { s: LYCAON }, 69, { s: 1999 }, 79, { s: GRACE }, 12),
      ...pulls(3, 90, { s: 14102 }, 95, { s: 14102 }),
    ]),
  })
  expect(panel('Open channels').textContent).toContain('No open channels')
  expect(counts('Exclusive Channel')).toEqual([
    '80 pulls',
    '70 pulls',
    'At least 43 pulls',
  ])
  const agents = region('Exclusive Channel')
  expect(agents.textContent).toContain('75 pulls per S-Rank')
  expect(
    within(agents).getByText('12 pulls since the last S-Rank')
  ).toBeTruthy()
  expect(within(agents).getByText('Unknown Agent')).toBeTruthy()
  // Both have more pulls than an S-Rank can take.
  expect(counts('W-Engine Channel')).toEqual(['Count unknown', 'Count unknown'])
  expect(region('W-Engine Channel').textContent).not.toContain('per S-Rank')
  expect(screen.queryByRole('button', { name: /What the counts/ })).toBeNull()
})

it('shows the latest S-Ranks of a channel first, and all on request', () => {
  const many = Array.from({ length: 15 }, () => [3, { s: ELLEN }]).flat()
  openPage({ pullHistory: history(pulls(2, ...many)) })
  expect(counts('Exclusive Channel')).toHaveLength(12)
  fireEvent.click(screen.getByRole('button', { name: 'Show all 15 S-Ranks' }))
  expect(counts('Exclusive Channel')).toHaveLength(15)
})

it('reveals older S-Ranks in batches and collapses back to the latest', () => {
  const many = Array.from({ length: 26 }, () => ({ s: ELLEN }))
  openPage({ pullHistory: history(pulls(2, ...many)) })
  const shown = () => counts('Exclusive Channel')
  expect(shown()).toHaveLength(12)
  fireEvent.click(screen.getByRole('button', { name: 'Show next 12 S-Ranks' }))
  expect(shown()).toHaveLength(24)
  const showAll = screen.getByRole('button', { name: 'Show all 26 S-Ranks' })
  showAll.focus()
  fireEvent.click(showAll)
  expect(shown().at(-1)).toBe('At least 1 pull')
  const collapse = screen.getByRole('button', { name: 'Show fewer' })
  expect(document.activeElement).toBe(collapse)
  fireEvent.click(collapse)
  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: 'Show next 12 S-Ranks' })
  )
  expect(shown()).toHaveLength(12)
})

it('filters thousands of pulls by channel and rank, a page at a time', async () => {
  openPage({
    pullHistory: history([
      ...pulls(2, 2000, { s: LYCAON }, 30, { s: ELLEN }),
      ...pulls(1, 2000),
    ]),
  })
  panel('All pulls')
  expect(screen.getByText('4,032 pulls')).toBeTruthy()
  expect(rows()).toHaveLength(50)
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  expect(screen.getByText('51 to 100 of 4,032')).toBeTruthy()
  await choose('Rank', 'S-Rank')
  expect(rows().map((row) => row.textContent)).toEqual([
    expect.stringMatching(/^EllenExclusive Channel/),
    expect.stringMatching(/^LycaonExclusive Channel/),
  ])
  // A column with the same value in each row only repeats the filter.
  expect(headers()).toEqual(['Item', 'Channel', 'Date'])
  expect(screen.queryByRole('button', { name: 'Next' })).toBeNull()
  await choose('Channel', 'Stable Channel')
  expect(screen.getByText('No pulls match these filters.')).toBeTruthy()
  await choose('Rank', 'All ranks')
  expect(headers()).toEqual(['Item', 'Rank', 'Date'])
  expect(screen.getByText('2,000 pulls')).toBeTruthy()
  expect(rows()).toHaveLength(50)
})

it('keeps the open tab in the address and the filters while tabs change', async () => {
  openPage(
    { pullHistory: history(pulls(2, 60, { s: ELLEN })) },
    '/pulls?view=all'
  )
  expect(screen.getByText('61 pulls')).toBeTruthy()
  await choose('Rank', 'S-Rank')
  panel('S-Rank history')
  expect(address).toBe('/pulls?view=history')
  panel('Open channels')
  expect(address).toBe('/pulls')
  panel('All pulls')
  expect(rows()).toHaveLength(1)
})

it('opens the channels for an address with an unknown tab', () => {
  openPage({ channels: [exclusive()] }, '/pulls?view=nope')
  expect(screen.getByRole('tab', { name: 'Open channels' }).ariaSelected).toBe(
    'true'
  )
})

it('follows new data, and tells an empty history from none', () => {
  openPage({ channels: [exclusive()], pullHistory: history([]) })
  expect(panel('S-Rank history').textContent).toContain('Empty pull history')
  act(() => {
    database.accountData.receive({
      version: 1,
      updatedAt: now + 1,
      channels: [exclusive({ pullsUntilS: 1 })],
      pullHistory: history(pulls(2, { s: ELLEN })),
    })
  })
  expect(openRow('Exclusive Channel').textContent).toContain(
    '1 pull to a sure S-Rank'
  )
  expect(counts('Exclusive Channel')).toEqual(['At least 1 pull'])
})

it('uses one live balance and separate pity and guarantees for the combination', async () => {
  openPage({
    items: [
      { id: 100, count: 160 },
      { id: 111, count: 1 },
      { id: 110, count: 500 },
    ],
    channels: [
      exclusive({ pullsUntilS: 1 }),
      channel(3, 111, { pullsUntilS: 1 }),
    ],
    pullHistory: history(pulls(2, { s: LYCAON }, 89)),
  })
  const odds = () => within(panel('Pull odds')).getByRole('status').textContent
  expect(odds()).toContain('75% with 2 pulls')
  const agent = screen.getByRole('checkbox', { name: /featured Agent/ })
  expect(agent.getAttribute('aria-checked')).toBe('true')
  expect(agent.hasAttribute('disabled')).toBe(true)
  fireEvent.click(screen.getByRole('checkbox', { name: /featured W-Engine/ }))
  // A certain result needs no percentage.
  expect(odds()).toBe('M0 + W1 · Estimated oddsTarget guaranteed')
  await choose('Agent Mindscape target', 'M1')
  expect(odds()).toContain('0% with 2 pulls')
  expect(screen.queryByText('How the odds work')).toBeNull()
  await choose('W-Engine copies target', 'W2')
  await choose('Agent Mindscape owned', 'M0')
  await choose('W-Engine copies owned', 'W1')
  panel('All pulls')
  expect(odds()).toBe('M1 + W2 · Estimated oddsTarget guaranteed')
  act(() => {
    database.accountData.receive({
      version: 1,
      updatedAt: now + 1,
      items: [{ id: 111, count: 1 }],
    })
  })
  expect(odds()).toContain('0% with 1 pull')
  expect(odds()).toContain('1 more pull for a guarantee')
  act(() => {
    database.accountData.receive({
      version: 1,
      updatedAt: now + 2,
      pullHistory: history(pulls(3, { s: 14102 })),
    })
  })
  expect(
    screen
      .getByRole('checkbox', { name: /featured W-Engine/ })
      .getAttribute('aria-checked')
  ).toBe('false')
})

it('allows a manual plan and never rounds an uncertain result to 100%', async () => {
  openPage()
  const odds = () => screen.getByRole('status').textContent
  const set = (name: string, value: string) =>
    fireEvent.change(screen.getByRole('spinbutton', { name }), {
      target: { value },
    })
  expect(odds()).toContain('Enter your available pulls')
  set('Available pulls', '339')
  expect(odds()).toContain('>99.99%')
  set('Available pulls', '2')
  expect(odds()).toContain('<0.01%')
  set('Agent Mindscape pity', '90')
  expect(odds()).toContain('Check the pity')
  set('Agent Mindscape pity', '89')
  set('W-Engine copies pity', '79')
  expect(odds()).toContain('37.5%')
  await choose('W-Engine copies target', 'None')
  set('Available pulls', '1')
  expect(odds()).toContain('50%')
  await choose('Agent Mindscape owned', 'M0')
  expect(odds()).toBe('M0 · Estimated oddsTarget reached')
  await choose('Agent Mindscape target', 'None')
  expect(odds()).toBe('Choose a target')
})

it('uses the inventory even if current limited channel counters are unavailable', () => {
  openPage(
    { items, channels: [exclusive({ endsAt: now - 1 }), channel(103, 111)] },
    '/pulls?view=odds'
  )
  expect(screen.getByRole('status').textContent).toContain('with 31 pulls')
  expect(screen.getByText('0–89')).toBeTruthy()
  expect(screen.getByText('0–79')).toBeTruthy()
})
