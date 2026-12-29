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
async function choose(filter: string, option: string) {
  fireEvent.keyDown(screen.getByRole('combobox', { name: filter }), {
    key: 'Enter',
  })
  fireEvent.keyDown(await screen.findByRole('option', { name: option }), {
    key: 'Enter',
  })
  await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
}

it('explains where the data comes from while there is none', () => {
  openPage()
  expect(screen.getByText(/Save pull history/)).toBeTruthy()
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
    'You can afford 31 pulls',
    '16 pulls short of a sure S-Rank',
    '9 Encrypted Master Tapes and 3,520 Polychromes',
  ])
    expect(within(agent).getByText(text)).toBeTruthy()
  expect(agent.textContent).toContain('47 pulls to a sure S-Rank')
  const bangboo = openRow('Bangboo Channel')
  for (const text of [
    'Selected: Sharkboo',
    'Always open',
    'You can afford 21 pulls',
    'Enough for a sure S-Rank',
    '21 Boopons',
  ])
    expect(within(bangboo).getByText(text)).toBeTruthy()
  expect(bangboo.querySelector('img')?.src).toContain('Boopon')
  const engine = openRow('W-Engine Channel')
  expect(within(engine).getByText('Featured: Unknown W-Engine')).toBeTruthy()
  expect(within(engine).getByText(/^Ended/)).toBeTruthy()
  const stable = openRow('Stable Channel')
  expect(within(stable).getByText('Always open')).toBeTruthy()
  expect(stable.querySelector('img')?.src).toContain('MasterTape')
  // Without a history the page says how to get one.
  expect(panel('S-Rank history').textContent).toContain('Save pull history')
  expect(panel('All pulls').textContent).toContain('Save pull history')
  expect(screen.queryByRole('table')).toBeNull()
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
      /sure to be the featured one/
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
  expect(panel('Open channels').textContent).toContain('has no open channels')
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
  // What the numbers and marks mean only shows on request.
  const info = (channel: string) => {
    const name = `What the counts of the ${channel} mean`
    fireEvent.click(screen.getByRole('button', { name }))
    return screen.getByRole('dialog', { name }).textContent
  }
  expect(screen.queryByText(/history starts part-way/)).toBeNull()
  const agentInfo = info('Exclusive Channel')
  expect(agentInfo).toContain('from the 2 S-Ranks whose full count is known')
  expect(agentInfo).toContain('history starts part-way')
  expect(agentInfo).not.toContain('pulls are missing')
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
  const engineInfo = info('W-Engine Channel')
  expect(engineInfo).toContain('pulls are missing')
  expect(engineInfo).not.toContain('average')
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
    expect.stringMatching(/^EllenS-Rank31 pullsExclusive Channel/),
    expect.stringMatching(/^LycaonS-RankCount unknownExclusive Channel/),
  ])
  expect(screen.queryByRole('button', { name: 'Next' })).toBeNull()
  await choose('Channel', 'Stable Channel')
  expect(screen.getByText('No pulls match these filters.')).toBeTruthy()
  await choose('Rank', 'All ranks')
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
  expect(panel('S-Rank history').textContent).toContain('listed no pulls')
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
  expect(odds()).toContain('100% with 2 pulls')
  await choose('Agent Mindscape target', 'M1')
  expect(odds()).toContain('0% with 2 pulls')
  const details = screen.getByText('How the odds work').closest('details')!
  expect(details.open).toBe(false)
  expect(details.textContent).toContain('2 Agent copies and 1 W-Engine copy')
  await choose('W-Engine copies target', 'W2')
  await choose('Agent Mindscape owned', 'M0')
  await choose('W-Engine copies owned', 'W1')
  panel('All pulls')
  expect(odds()).toContain('M1 + W2')
  expect(odds()).toContain('100% with 2 pulls')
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
  expect(odds()).toContain('Target reached')
  await choose('Agent Mindscape target', 'None')
  expect(odds()).toBe('Choose a target')
})

it('uses the inventory even if current limited channel counters are unavailable', () => {
  openPage(
    { items, channels: [exclusive({ endsAt: now - 1 }), channel(103, 111)] },
    '/pulls?view=odds'
  )
  expect(screen.getByRole('status').textContent).toContain('with 31 pulls')
  expect(screen.getAllByText(/Manual pity/)).toHaveLength(2)
})
