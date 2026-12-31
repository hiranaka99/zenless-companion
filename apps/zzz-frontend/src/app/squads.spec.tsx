import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import {
  type EndgameRoom,
  teamCharacterKeys,
  ZzzDatabase,
} from '@zenless-companion/zzz/db'
import { DatabaseContext } from '@zenless-companion/zzz/db-ui'
import PageSquads from '@zenless-companion/zzz/page-squads'
import Endgame from '@zenless-companion/zzz/page-squads/endgame'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { testDatabaseContext } from '../../../../tools/testing/testDatabaseContext'

const thrallEnemies = {
  31353: {
    id: 30042,
    name: 'Ye Shiyuan the Thrall',
    image:
      'UI/Sprite/A1DynamicLoad/BossCard/UnPacker/BossCardLv04/Monster_Awakener.png',
  },
}
const room = (
  weak: object,
  resists: object = {},
  monster_list: object = thrallEnemies
) => ({
  monster_list,
  monster_weakness: weak,
  monster_resistance: resists,
})
const boss = (name: string, id: string, weak: object, resists?: object) => ({
  name,
  monster_level: 70,
  layer_room: { [id]: room(weak, resists) },
})
const frontier = (
  stage_num: number,
  layer_room: object,
  child: number[] = []
) => ({
  name: '',
  stage_num,
  monster_level: 65,
  layer_room,
  child,
})
// Cut down from the answers of 28 December 2026.
const files: Record<string, object> = {
  'manifest.json': { zzz: { live: '3.4' } },
  'zzz/3.4/boss.json': {
    690521: { begin: '2026-12-18 04:00:00', end: '2027-01-01 03:59:59' },
    690531: { begin: '2027-01-01 04:00:00', end: '2027-01-15 03:59:59' },
  },
  'zzz/3.4/shiyu.json': {
    62064: { begin: '2026-12-25 04:00:00', end: '2027-01-08 03:59:59' },
  },
  'zzz/3.4/en/boss/690521.json': {
    modes: [
      {
        id: 690521,
        zone_type: 1001,
        zone: {
          69052102: boss(
            'Ye Shiyuan the Thrall',
            '690521021',
            { 202: 'Ice' },
            { 203: 'Electric' }
          ),
          69052103: boss('Girtablullu', '690521031', { 204: 'Wind' }),
        },
      },
    ],
  },
  'zzz/3.4/en/boss/690531.json': {
    modes: [
      {
        id: 690531,
        zone_type: 1001,
        zone: { 69053101: boss('Kusarikku', '690531011', { 201: 'Fire' }) },
      },
    ],
  },
  'zzz/3.4/en/shiyu/62064.json': {
    zone: {
      6206404: frontier(4, {
        62064041: room({ 203: 'Electric' }),
        62064042: room({ 200: 'Physical' }),
      }),
      6206405: frontier(5, {}, [62064051]),
      62064051: frontier(5, {
        62064051: room(
          { 205: 'Ether' },
          {},
          {
            11052: {
              id: 300021,
              name: 'Guardian MK II',
              image:
                'UI/Sprite/A1DynamicLoad/BossCard/UnPacker/BossCardLv02/Monster_GuardianPro.png',
            },
            11262: {
              id: 200091,
              name: 'Assault Gunner',
              image: 'https://example.org/untrusted.png',
            },
            31442: { id: 30015, name: 'Mirage Archer Unit' },
          }
        ),
      }),
    },
  },
}
const answer = async (url: string) => {
  const file = files[url.slice('https://static.nanoka.cc/'.length)]
  return file ? Response.json(file) : new Response('', { status: 404 })
}
const fetchMock = vi.fn(answer)
const thrall: EndgameRoom = {
  mode: 'deadlyAssault',
  period: '690521',
  room: '690521021',
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 28, 12), toFake: ['Date'] })
  fetchMock.mockReset().mockImplementation(answer)
  vi.stubGlobal('fetch', fetchMock)
  // Radix menus and selects use these, which jsdom lacks.
  Element.prototype.scrollIntoView = () => {}
  Element.prototype.hasPointerCapture = () => false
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
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function Address() {
  return <span data-testid="address">{useLocation().pathname}</span>
}
function setup(address = '/squads') {
  const database = new ZzzDatabase(1, createTestSandboxStorage())
  for (const key of ['Miyabi', 'Nicole', 'Billy'] as const)
    database.chars.getOrCreate(key)
  const open = () =>
    render(
      <DatabaseContext.Provider value={testDatabaseContext(database)}>
        <MemoryRouter initialEntries={[address]}>
          <Routes>
            <Route path="/squads" element={<PageSquads />} />
            <Route path="/endgame" element={<Endgame />} />
            <Route path="*" element={null} />
          </Routes>
          <Address />
        </MemoryRouter>
      </DatabaseContext.Provider>
    )
  const add = (
    name: string,
    ...agents: Parameters<typeof database.chars.get>[0][]
  ) =>
    database.namedSquads.create({
      name,
      agents: agents as 'Miyabi'[],
      bangboo: 'Snap',
    })!
  return { database, open, add }
}
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const enter = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } })
// Radix menus open on pointerdown or a key, not on click.
const openMenu = (trigger: HTMLElement) =>
  fireEvent.keyDown(trigger, { key: 'Enter' })
const squadNames = () =>
  screen.getAllByRole('article').map((row) => row.getAttribute('aria-label'))

it('creates a squad and shows what its Agents lack', async () => {
  const { database, open } = setup()
  open()
  screen.getByText('No squads yet')
  fireEvent.click(button('New squad'))
  const loading = screen.getByRole('status', { name: 'Loading squad editor…' })
  const dialog = within(
    await screen.findByRole('dialog', { name: 'New squad' })
  )
  expect(loading.isConnected).toBe(false)
  enter(dialog.getByLabelText('Name'), 'Bosses')
  enter(dialog.getByRole('searchbox', { name: 'Find an Agent' }), 'mi')
  fireEvent.click(dialog.getByRole('button', { name: 'Miyabi' }))
  enter(dialog.getByRole('searchbox'), '')
  fireEvent.click(dialog.getByRole('button', { name: 'Orphie & Magus' }))
  fireEvent.click(dialog.getByRole('button', { name: 'Billy' }))
  dialog.getByText('3 of 3 chosen')
  expect(dialog.getByRole('button', { name: 'Nicole' })).toHaveProperty(
    'disabled',
    true
  )
  fireEvent.click(dialog.getByRole('button', { name: 'Remove Billy' }))
  fireEvent.click(dialog.getByRole('button', { name: 'Save squad' }))

  expect(database.namedSquads.list).toMatchObject([
    { name: 'Bosses', agents: ['Miyabi', 'OrphieMagus'] },
  ])
  const squad = within(screen.getByRole('article', { name: 'Bosses' }))
  expect(squad.getByRole('link', { name: 'Miyabi' }).getAttribute('href')).toBe(
    '/characters/Miyabi'
  )
  squad.getByText('No W-Engine')
  squad.getByText('6 discs missing')
  squad.getByText('Not in your Agents')
})

it('keeps the typed squad name and selection as the roster changes', async () => {
  const { database, open } = setup()
  open()
  fireEvent.click(button('New squad'))
  const dialog = within(
    await screen.findByRole('dialog', { name: 'New squad' })
  )
  enter(dialog.getByLabelText('Name'), 'New team')
  enter(dialog.getByRole('searchbox'), 'Billy')
  fireEvent.click(dialog.getByRole('button', { name: 'Billy' }))
  act(() => {
    database.chars.remove('Billy')
  })
  const others = dialog.getByRole('region', { name: 'Not in your Agents' })
  expect(
    within(others).getByRole('button', { name: 'Billy', pressed: true })
  ).toBeTruthy()
  fireEvent.click(dialog.getByRole('button', { name: 'Save squad' }))
  expect(squadNames()).toEqual(['New team'])
  screen.getByText('Not in your Agents')
})

it('renames and changes a squad', async () => {
  const { database, open, add } = setup()
  const id = add('Old', 'Miyabi', 'Nicole')
  open()
  fireEvent.click(button('Edit Old'))
  const dialog = within(
    await screen.findByRole('dialog', { name: 'Edit squad' })
  )
  enter(dialog.getByLabelText('Name'), '')
  fireEvent.click(dialog.getByRole('button', { name: 'Remove Nicole' }))
  fireEvent.click(dialog.getByRole('button', { name: 'Billy' }))
  fireEvent.click(dialog.getByRole('button', { name: 'Save squad' }))
  expect(database.namedSquads.get(id)).toMatchObject({
    name: '',
    agents: ['Miyabi', 'Billy'],
    bangboo: 'Snap',
  })
  // Without a name it goes by its Agents.
  screen.getByRole('article', { name: 'Miyabi and Billy' })
})

it('moves squads, and deletes one with undo', async () => {
  const { open, add } = setup()
  for (const name of ['A', 'B', 'C']) add(name, 'Miyabi')
  open()
  openMenu(button('More for C'))
  fireEvent.click(screen.getByRole('menuitem', { name: 'Move up' }))
  expect(squadNames()).toEqual(['A', 'C', 'B'])
  openMenu(button('More for C'))
  fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
  expect(squadNames()).toEqual(['A', 'B'])
  expect(screen.getByRole('status').textContent).toBe('Deleted squad “C”.')
  await waitFor(() => expect(document.activeElement).toBe(button('Undo')))
  fireEvent.click(button('Undo'))
  expect(squadNames()).toEqual(['A', 'C', 'B'])
  expect(screen.queryByRole('status')).toBeNull()
})

it('says what it replaces before it uses a squad in Optimize', async () => {
  const { database, open, add } = setup()
  database.teams.setTeammate('Nicole', 'Billy', 0)
  database.teams.setBangboo('Nicole', 'Knightboo')
  add('Ice', 'Miyabi', 'Nicole', 'Rina')
  open()
  fireEvent.click(button('Use Ice in Optimize'))
  const dialog = within(screen.getByRole('dialog', { name: 'Use in Optimize' }))
  fireEvent.click(dialog.getByRole('radio', { name: 'Nicole' }))
  dialog.getByText('Miyabi and Rina instead of Billy')
  dialog.getByText('Snap instead of Knightboo')
  dialog.getByText('Also adds Rina to your Agents.')
  expect(teamCharacterKeys(database.teams.get('Nicole')!)).toEqual([
    'Nicole',
    'Billy',
  ])
  fireEvent.click(dialog.getByRole('button', { name: 'Use for Nicole' }))
  expect(teamCharacterKeys(database.teams.get('Nicole')!)).toEqual([
    'Nicole',
    'Miyabi',
    'Rina',
  ])
  expect(database.teams.get('Nicole')?.bangboo?.key).toBe('Snap')
  expect(screen.getByTestId('address').textContent).toBe('/optimize/Nicole')
})

it('shows which Bangboo carries over without claiming a replacement', async () => {
  const { database, open } = setup()
  database.teams.setBangboo('Miyabi', 'Knightboo')
  database.namedSquads.create({ name: 'Ice', agents: ['Miyabi', 'Nicole'] })
  open()
  fireEvent.click(button('Use Ice in Optimize'))
  const dialog = within(screen.getByRole('dialog', { name: 'Use in Optimize' }))
  expect(dialog.queryByText('Teammates')).toBeNull()
  expect(dialog.queryByText('Bangboo')).toBeNull()
  dialog.getByText('Keeps Knightboo in Optimize.')
  fireEvent.click(dialog.getByRole('button', { name: 'Use for Miyabi' }))
  expect(teamCharacterKeys(database.teams.get('Miyabi')!)).toEqual([
    'Miyabi',
    'Nicole',
  ])
  expect(database.teams.get('Miyabi')?.bangboo?.key).toBe('Knightboo')
})

it('names a Bangboo that it adds in Optimize', () => {
  const { open, add } = setup()
  add('Ice', 'Miyabi')
  open()
  fireEvent.click(button('Use Ice in Optimize'))
  const dialog = within(screen.getByRole('dialog', { name: 'Use in Optimize' }))
  dialog.getByText('Bangboo')
  dialog.getByText('Snap')
  expect(dialog.queryByText('Teammates')).toBeNull()
})

it('shows the level of an Agent only below the maximum', () => {
  const { database, open, add } = setup()
  database.chars.set('Miyabi', { level: 60, mindscape: 2 })
  database.chars.set('Nicole', { level: 59, mindscape: 1 })
  add('Ice', 'Miyabi', 'Nicole')
  open()
  screen.getByText('M2')
  screen.getByText('Lv. 59, M1')
})

const fightRow = async (name: string) =>
  within((await screen.findByRole('heading', { name })).closest('li')!)

it('shows live enemy portraits and keeps names when artwork is unavailable', async () => {
  const { open } = setup('/endgame')
  open()
  const boss = await fightRow('Ye Shiyuan the Thrall')
  const portrait = boss.getByAltText('')
  expect(portrait.getAttribute('src')).toBe(
    'https://static.nanoka.cc/assets/zzz/Monster_Awakener.webp'
  )
  fireEvent.error(portrait)
  expect(portrait.hidden).toBe(true)
  boss.getByRole('heading', { name: 'Ye Shiyuan the Thrall' })

  const room = await fightRow('Room 1')
  expect(room.getByAltText('').getAttribute('src')).toBe(
    'https://static.nanoka.cc/assets/zzz/Monster_GuardianPro.webp'
  )
  room.getByText('Guardian MK II')
  room.getByText('Assault Gunner')
  room.getByText('Mirage Archer Unit')
})

it('shows fight attributes without a squad picker or roster matches', async () => {
  const { open, add } = setup('/endgame')
  add('Ice', 'Miyabi', 'Nicole')
  open()
  const row = await fightRow('Ye Shiyuan the Thrall')
  row.getByRole('img', { name: 'Ice' })
  row.getByRole('img', { name: 'Electric' })
  expect(row.queryByText('Your matches')).toBeNull()
  expect(row.queryByRole('img', { name: 'Miyabi' })).toBeNull()
  expect(row.queryByRole('img', { name: 'Billy' })).toBeNull()
  screen.getByText('Ends January 1, in 4 days')
  screen.getByRole('heading', { name: 'Trial' })
  await screen.findByRole('heading', { name: 'Fifth Frontier' })
  expect(
    screen.queryByText('Each Agent and Bangboo can only be used once.')
  ).toBeNull()
  expect(screen.queryByText('Each room needs different Agents.')).toBeNull()

  expect(screen.queryByRole('button', { name: /Choose a squad/ })).toBeNull()
})

it('gives the level of a stage once, and per fight if they differ', async () => {
  const { open } = setup('/endgame')
  const { unmount } = open()
  const stage = async () =>
    within(
      (await screen.findByRole('heading', { name: 'Trial' })).closest(
        'section'
      )!
    )
  expect((await stage()).getAllByText('Lv. 70')).toHaveLength(1)
  unmount()

  const path = 'zzz/3.4/en/boss/690521.json'
  const other = structuredClone(files[path]) as {
    modes: { zone: Record<string, { monster_level: number }> }[]
  }
  other.modes[0].zone[69052103].monster_level = 65
  fetchMock.mockImplementation(async (url) =>
    url.endsWith(path) ? Response.json(other) : answer(url)
  )
  open()
  const row = await fightRow('Girtablullu')
  row.getByText('Lv. 65')
  expect((await stage()).getAllByText(/^Lv\. /)).toHaveLength(2)
})

it('keeps existing assignments and lets you clear a conflict without deleting the squad', async () => {
  const { database, open, add } = setup('/endgame')
  const secondRoom = { ...thrall, room: '690521031' }
  const second = add('Second', 'Nicole', 'Billy')
  database.namedSquads.assign(thrall, add('Ice', 'Miyabi', 'Nicole'))
  database.namedSquads.assign(secondRoom, second)
  open()
  const row = await fightRow('Ye Shiyuan the Thrall')
  row.getByText('Match weakness: Miyabi')
  const other = await fightRow('Girtablullu')
  other.getByText(
    'Nicole and Snap can’t be used again, already in Ye Shiyuan the Thrall'
  )
  fireEvent.click(button('Unassign squad from Girtablullu'))
  expect(database.namedSquads.inRoom(secondRoom)).toBeUndefined()
  expect(database.namedSquads.get(second)?.name).toBe('Second')
  expect(other.queryByText('Assigned squad')).toBeNull()
  expect(other.queryByRole('button', { name: /Choose a squad/ })).toBeNull()
})

it('only mentions repeats in frontiers without a stated rule', async () => {
  const { database, open, add } = setup('/endgame')
  const shiyu = { mode: 'shiyuDefense', period: '62064' } as const
  database.namedSquads.assign({ ...shiyu, room: '62064041' }, add('A', 'Billy'))
  database.namedSquads.assign({ ...shiyu, room: '62064042' }, add('B', 'Billy'))
  open()
  fireEvent.click(
    await screen.findByRole('button', { name: 'Earlier frontiers' })
  )
  screen.getByRole('heading', { name: 'Fourth Frontier' })
  screen.getByText('Billy and Snap also in Room 1')
  expect(screen.queryByText(/can’t be used again/)).toBeNull()
})

it('starts the next period without the squads of the last one', async () => {
  const { database, open, add } = setup('/endgame')
  database.namedSquads.assign(thrall, add('Ice', 'Miyabi'))
  vi.setSystemTime(new Date(2027, 0, 2))
  open()
  await screen.findByRole('heading', { name: 'Kusarikku' })
  expect(screen.queryByText('Assigned squad')).toBeNull()
  expect(screen.queryByText('Ice')).toBeNull()
})

it('says what is missing without the host, keeps squads working and tries again', async () => {
  fetchMock.mockRejectedValue(new Error('Offline'))
  const { database, open, add } = setup('/endgame')
  database.namedSquads.assign(thrall, add('Ice', 'Miyabi'))
  open()
  expect(await screen.findAllByRole('alert')).toHaveLength(2)
  screen.getByText(/^Deadly Assault couldn’t be loaded/)
  fetchMock.mockImplementation(answer)
  fireEvent.click(screen.getAllByRole('button', { name: 'Try again' })[0])
  await screen.findByRole('button', {
    name: 'Unassign squad from Ye Shiyuan the Thrall',
  })
  expect(screen.queryByRole('alert')).toBeNull()
})

it('redirects old Endgame links to the standalone page', async () => {
  const { open } = setup('/squads?view=endgame')
  open()
  await screen.findByRole('heading', { name: 'Endgame', level: 1 })
  expect(screen.getByTestId('address').textContent).toBe('/endgame')
  expect(screen.queryByRole('tablist')).toBeNull()
})

// Synthetic lineups in the format of Labz55 Performance Explorer.
// https://labz55.com/data/performance-explorer/rotations/da-3-4-phase-2/bootstrap.json
const community = 'https://labz55.com/data/performance-explorer'
const rotation = {
  id: 'da-3-4-phase-2',
  content: 'Deadly Assault',
  startsAt: '2026-12-18T03:00:00+07:00',
}
const runs = (boss: string, sourceCount: number, ...agents: string[]) => ({
  rotationId: rotation.id,
  boss,
  sourceCount,
  team: agents.map((agentName) => ({ agentName })),
})
const communityFiles =
  (teams: object[], startsAt = rotation.startsAt) =>
  async (url: string) => {
    if (url === `${community}/manifest.json`)
      return Response.json({
        schemaVersion: 1,
        rotations: [
          { ...rotation, startsAt: null },
          { ...rotation, startsAt },
        ],
      })
    if (url === `${community}/rotations/${rotation.id}/bootstrap.json`)
      return Response.json({
        schemaVersion: 1,
        rotation,
        teamPages: [{ teams }],
      })
    return answer(url)
  }

it('previews one team with available Agents and only assigns a reviewed squad on save', async () => {
  const boss = 'The Thrall - Ye Shiyuan'
  fetchMock.mockImplementation(
    communityFiles([
      runs(boss, 10, 'Ellen Joe', 'Nicole Demara', 'Billy Kid'),
      runs(boss, 9, 'Hoshimi Miyabi', 'Nicole Demara', 'Corin Wickes'),
      runs(boss, 2, 'Hoshimi Miyabi', 'Nicole Demara', 'Billy Kid'),
      runs(boss, 5, 'Billy Kid', 'Hoshimi Miyabi', 'Corin Wickes'),
      runs(boss, 15, 'Unknown Agent', 'Nicole Demara', 'Billy Kid'),
      runs(boss, 12, 'Billy Kid', 'Billy Kid', 'Miyabi'),
      runs('Different boss', 20, 'Ellen Joe', 'Nicole Demara', 'Billy Kid'),
    ])
  )
  const { database, open, add } = setup('/endgame')
  database.chars.getOrCreate('Corin')
  database.namedSquads.assign(
    { ...thrall, room: '690521031' },
    add('Other fight', 'Corin')
  )
  open()
  const row = await fightRow('Ye Shiyuan the Thrall')
  expect(row.queryByRole('button', { name: /Choose a squad/ })).toBeNull()
  const preview = await row.findByRole('button', { name: /^Review Miyabi/ })
  expect(
    within(preview)
      .getAllByRole('img')
      .map((img) => img.getAttribute('alt'))
  ).toEqual(['Miyabi', 'Nicole', 'Billy'])
  within(preview).getByText('Miyabi, Nicole, and Billy')
  within(preview).getByText('Recommended by 2 sources')
  expect(row.queryByRole('img', { name: 'Ellen' })).toBeNull()
  expect(screen.queryByRole('dialog')).toBeNull()
  fireEvent.click(preview)
  await screen.findByRole('button', { name: 'Remove Miyabi' })
  fireEvent.click(button('Cancel'))
  expect(database.namedSquads.inRoom(thrall)).toBeUndefined()
  const trigger = row.getByRole('button', { name: /View all teams/ })
  fireEvent.click(trigger)
  const dialog = within(
    screen.getByRole('dialog', { name: /Recommended teams/ })
  )
  const options = await dialog.findAllByRole('listitem')
  expect(options).toHaveLength(4)
  within(options[0]).getByText('2 sources')
  within(options[1]).getByText('Missing Ellen')
  within(options[2]).getByText(/Already assigned elsewhere · Corin/)
  const review = within(options[0]).getByRole('button')
  fireEvent.click(review)
  button('Remove Miyabi')
  button('Remove Nicole')
  button('Remove Billy')
  fireEvent.click(button('Cancel'))
  expect(database.namedSquads.inRoom(thrall)).toBeUndefined()
  fireEvent.click(review)
  fireEvent.click(button('Save squad'))
  expect(database.namedSquads.inRoom(thrall)?.agents).toEqual([
    'Miyabi',
    'Nicole',
    'Billy',
  ])
  row.getByText('Assigned squad')
  expect(row.queryByRole('button', { name: /^Review / })).toBeNull()
  fireEvent.click(trigger)
  await screen.findByText('2 sources')
  expect(
    fetchMock.mock.calls.filter(([url]) => url.endsWith('bootstrap.json'))
  ).toHaveLength(1)
})

it('returns focus to the team list button when a saved squad replaces its preview', async () => {
  fetchMock.mockImplementation(
    communityFiles([
      runs(
        'The Thrall - Ye Shiyuan',
        2,
        'Hoshimi Miyabi',
        'Nicole Demara',
        'Billy Kid'
      ),
    ])
  )
  const { open } = setup('/endgame')
  open()
  const row = await fightRow('Ye Shiyuan the Thrall')
  const preview = await row.findByRole('button', { name: /^Review / })
  const trigger = row.getByRole('button', { name: /View all teams/ })
  preview.focus()
  fireEvent.click(preview)
  fireEvent.click(await screen.findByRole('button', { name: 'Save squad' }))
  await waitFor(() => expect(document.activeElement).toBe(trigger))
  fireEvent.click(button('Unassign squad from Ye Shiyuan the Thrall'))
  row.getByRole('button', { name: /^Review / })
})

it('filters teams by one or more Agents and resets the search on reopening', async () => {
  const boss = 'The Thrall - Ye Shiyuan'
  fetchMock.mockImplementation(
    communityFiles([
      runs(boss, 10, 'Ellen Joe', 'Nicole Demara', 'Billy Kid'),
      runs(boss, 9, 'Hoshimi Miyabi', 'Nicole Demara', 'Corin Wickes'),
      runs(boss, 2, 'Hoshimi Miyabi', 'Nicole Demara', 'Billy Kid'),
    ])
  )
  const { open } = setup('/endgame')
  open()
  const row = await fightRow('Ye Shiyuan the Thrall')
  const trigger = await row.findByRole('button', { name: /View all teams/ })
  fireEvent.click(trigger)
  const dialog = within(screen.getByRole('dialog'))
  const search = dialog.getByRole('searchbox', {
    name: 'Filter teams by Agent',
  })
  enter(search, '  MIYABI ')
  dialog.getByText('2 teams')
  enter(search, 'miyabi  billy')
  dialog.getByText('1 team')
  expect(dialog.getAllByRole('listitem')).toHaveLength(1)
  dialog.getByText('Miyabi, Nicole, and Billy')
  enter(search, 'ellen miyabi')
  dialog.getByText('No teams match these Agents.')
  fireEvent.click(dialog.getByRole('button', { name: 'Close' }))
  fireEvent.click(trigger)
  within(screen.getByRole('dialog')).getByText('3 teams')
})

it('retries community data separately and skips suggestions from another rotation', async () => {
  const { open } = setup('/endgame')
  open()
  const row = await fightRow('Ye Shiyuan the Thrall')
  const mode = within(screen.getByRole('region', { name: 'Deadly Assault' }))
  await mode.findByText(/Couldn’t load community teams/)
  expect(row.queryByRole('button', { name: /Choose a squad/ })).toBeNull()
  fetchMock.mockImplementation(communityFiles([], '2026-12-02'))
  fireEvent.click(mode.getByRole('button', { name: 'Retry teams' }))
  await row.findByText('No recommendations yet.')
  expect(
    fetchMock.mock.calls.some(([url]) => url.endsWith('bootstrap.json'))
  ).toBe(false)
})

it('matches a Shiyu team by enemy in the last frontier only', async () => {
  const shiyu = {
    id: 'shiyu-defense-3-4-phase-2',
    content: 'Shiyu Defense',
    startsAt: '2026-12-25',
  }
  fetchMock.mockImplementation(async (url) => {
    if (url === `${community}/manifest.json`)
      return Response.json({ schemaVersion: 1, rotations: [rotation, shiyu] })
    if (url === `${community}/rotations/${shiyu.id}/bootstrap.json`)
      return Response.json({
        schemaVersion: 1,
        rotation: shiyu,
        teamPages: [
          {
            teams: [
              {
                ...runs(
                  'Mirage Archer Unit',
                  1,
                  'Nicole Demara',
                  'Billy Kid',
                  'Hoshimi Miyabi'
                ),
                rotationId: shiyu.id,
              },
            ],
          },
        ],
      })
    return answer(url)
  })
  const { open } = setup('/endgame')
  open()
  fireEvent.click(
    await screen.findByRole('button', { name: 'Earlier frontiers' })
  )
  fireEvent.click(
    await screen.findByRole('button', { name: 'View all teams for Room 1' })
  )
  within(screen.getByRole('dialog')).getByText('1 source')
})

it('explains a lost trigger in the draft and keeps the saved lineup on cancel', async () => {
  const { database, open, add } = setup()
  database.chars.getOrCreate('Sunna')
  const id = add('Trial', 'YeShunguang', 'Dialyn', 'Sunna')
  open()
  fireEvent.click(screen.getByText('Squad synergy'))
  screen.getByRole('link', { name: 'Sunna → Ye Shunguang' })
  fireEvent.click(button('Edit Trial'))
  const dialog = within(
    await screen.findByRole('dialog', { name: 'Edit squad' })
  )
  fireEvent.click(dialog.getByRole('button', { name: 'Remove Sunna' }))
  fireEvent.click(
    dialog.getByRole('button', { name: 'Add Sunna for Qingming Sword Force' })
  )
  expect(dialog.queryByText('Lost')).toBeNull()
  fireEvent.click(dialog.getByRole('button', { name: 'Remove Sunna' }))
  fireEvent.click(dialog.getByRole('button', { name: 'Astra Yao' }))
  dialog.getByText('3 of 3 Additional Abilities eligible')
  dialog.getByText('Qingming Sword Force · No known teammate trigger')
  const lost = dialog
    .getAllByText('Lost')
    .map((el) => el.parentElement?.textContent)
    .join(' ')
  expect(lost).toContain('Qingming Sword Force (Sunna)')
  expect(lost).toContain('Daydreamer’s Counterpoint')
  expect(dialog.getByText('Gained').parentElement?.textContent).toContain(
    'Quick Assists to Chain Attacks'
  )
  fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }))
  expect(database.namedSquads.get(id)?.agents).toEqual([
    'YeShunguang',
    'Dialyn',
    'Sunna',
  ])
})

it('allows named plans but rejects untouched and whitespace-only squads', async () => {
  const { open, database } = setup()
  open()
  fireEvent.click(button('New squad'))
  const dialog = within(
    await screen.findByRole('dialog', { name: 'New squad' })
  )
  const save = dialog.getByRole('button', { name: 'Save squad' })
  expect(save).toHaveProperty('disabled', true)
  const name = dialog.getByLabelText('Name')
  enter(name, '   ')
  fireEvent.submit(name.closest('form')!)
  expect(database.namedSquads.size).toBe(0)
  enter(name, 'Future')
  fireEvent.click(save)
  button('Add an Agent to Future')
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: 'Future' })
    )
  )
  screen.getByText('Saved squad “Future”.')
})

it('restores several deleted squads in order and focuses the last restored heading', async () => {
  const { open, add } = setup()
  for (const name of ['One', 'Two', 'Three']) add(name, 'Miyabi')
  open()
  for (const name of ['Two', 'Three']) {
    openMenu(button(`More for ${name}`))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
  }
  expect(squadNames()).toEqual(['One'])
  fireEvent.click(button('Undo all deletions'))
  expect(squadNames()).toEqual(['One', 'Two', 'Three'])
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: 'Three' })
    )
  )
})

it('clears search, asks before dropping edits and lets the player resume', async () => {
  const { open } = setup()
  open()
  fireEvent.click(button('New squad'))
  const dialog = within(
    await screen.findByRole('dialog', { name: 'New squad' })
  )
  const search = dialog.getByRole('searchbox')
  fireEvent.click(dialog.getByRole('button', { name: 'Miyabi' }))
  enter(search, 'Nicole')
  expect(dialog.queryByText('Teammates to try')).toBeNull()
  fireEvent.keyDown(search, { key: 'Escape' })
  expect(search).toHaveProperty('value', '')
  fireEvent.keyDown(search, { key: 'Escape' })
  fireEvent.click(await screen.findByRole('button', { name: 'Keep editing' }))
  fireEvent.click(dialog.getByRole('button', { name: 'Remove Miyabi' }))
  expect(document.activeElement).toBe(search)
  fireEvent.click(dialog.getByRole('button', { name: 'Skip to squad actions' }))
  expect(document.activeElement).toBe(
    dialog.getByRole('button', { name: 'Cancel' })
  )
})

it('restores a failed edit in this tab without overwriting a changed original', async () => {
  const { open, add, database } = setup()
  const id = add('Original', 'Billy')
  const first = open()
  fireEvent.click(button('Edit Original'))
  const dialog = within(
    await screen.findByRole('dialog', { name: 'Edit squad' })
  )
  enter(dialog.getByLabelText('Name'), 'Recovered')
  fireEvent.click(dialog.getByRole('button', { name: 'Nicole' }))
  const current = vi.spyOn(database, 'isCurrent').mockReturnValue(false)
  fireEvent.click(dialog.getByRole('button', { name: 'Save squad' }))
  dialog.getByRole('button', { name: 'Reload and restore' })
  first.unmount()
  current.mockRestore()
  database.namedSquads.set(id, { name: 'Edited elsewhere' })
  open()
  const restored = within(
    await screen.findByRole('dialog', { name: 'New squad' })
  )
  expect(restored.getByLabelText('Name')).toHaveProperty('value', 'Recovered')
  restored.getByRole('button', { name: 'Remove Nicole' })
  fireEvent.click(restored.getByRole('button', { name: 'Save squad' }))
  expect(squadNames()).toEqual(['Edited elsewhere', 'Recovered'])
  expect(database.namedSquads.list[1].bangboo).toBe('Snap')
})

it('makes missing Agents explicit before adding them to simulate', () => {
  const { open, add, database } = setup()
  const id = add('Plan', 'Billy', 'Rina', 'Lucy')
  open()
  expect(screen.queryByRole('link', { name: 'Simulate Plan' })).toBeNull()
  fireEvent.click(button('Add Rina to your Agents?'))
  fireEvent.click(button('Cancel'))
  expect(database.chars.get('Rina')).toBeUndefined()
  fireEvent.click(button('Add missing Agents for Plan'))
  fireEvent.click(button('Add and simulate'))
  expect(database.chars.get('Rina')).toBeTruthy()
  expect(database.chars.get('Lucy')).toBeTruthy()
  expect(screen.getByTestId('address').textContent).toBe(`/simulate/${id}`)
})

it('asks before adding a missing solo Agent even when no teammates change', () => {
  const { open, database } = setup()
  database.namedSquads.create({ name: 'Solo', agents: ['Lucy'] })
  open()
  fireEvent.click(button('Use Solo in Optimize'))
  expect(screen.queryByText(/already has this squad/)).toBeNull()
  screen.getByText('Also adds Lucy to your Agents.')
  expect(database.chars.get('Lucy')).toBeUndefined()
  fireEvent.click(button('Use for Lucy'))
  expect(database.chars.get('Lucy')).toBeTruthy()
  expect(screen.getByTestId('address').textContent).toBe('/optimize/Lucy')
})

it('reopens the selected Optimize target for review after a failed handoff', async () => {
  const { open, add, database } = setup()
  add('Practice', 'Miyabi', 'Nicole')
  const first = open()
  fireEvent.click(button('Use Practice in Optimize'))
  fireEvent.click(screen.getByRole('radio', { name: 'Nicole' }))
  const current = vi.spyOn(database, 'isCurrent').mockReturnValue(false)
  fireEvent.click(button('Use for Nicole'))
  button('Reload and restore')
  first.unmount()
  current.mockRestore()
  open()
  expect(
    screen.getByRole('radio', { name: 'Nicole' }).getAttribute('aria-checked')
  ).toBe('true')
  expect(database.teams.get('Nicole')).toBeUndefined()
  fireEvent.click(button('Cancel'))
  expect(screen.queryByRole('dialog')).toBeNull()
})
