import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { otherBangbooIcon } from '@zenless-companion/zzz/assets/bangboos'
import type { Pull } from '@zenless-companion/zzz/db'
import { pullItem } from './items'
import {
  affordablePulls,
  type Channel,
  channelHistories,
  lostToUnfeatured,
  newestFirst,
  timeLeft,
} from './pulls'

const start = 1_766_000_000
const LYCAON = 1141
const ELLEN = 1191

/** One pull a minute from old to new. A number is that many B-Ranks. */
function pullsOf(
  channelType: number,
  ...parts: (number | { s: number })[]
): Pull[] {
  const items = parts.flatMap((part) =>
    typeof part === 'number'
      ? Array.from({ length: part }, () => ({ itemId: 12001, rank: 2 }))
      : { itemId: part.s, rank: 4 }
  )
  return items.map((item, i) => ({
    ...item,
    id: String(channelType * 1_000_000 + i),
    channelType,
    time: start + i * 60,
  }))
}
const only = (pulls: Pull[]) => {
  const [history, ...others] = channelHistories(pulls).histories
  expect(others).toEqual([])
  return { ...history, took: history.sRanks.map(({ took }) => took) }
}
const channel = (changes: Partial<Channel> = {}): Channel => ({
  id: 2001,
  type: 2,
  scheduleId: 2001050,
  startsAt: start,
  endsAt: start + 1_000_000,
  cost: [{ itemId: 111, count: 1 }],
  featuredS: [ELLEN],
  featuredA: [],
  pullsUntilS: 71,
  pullsUntilA: 4,
  ...changes,
})

describe('channelHistories', () => {
  test('orders all pulls across channels while keeping counts channel-specific', () => {
    const [older, newer] = pullsOf(2, 1, { s: ELLEN })
    const [other] = pullsOf(1, { s: LYCAON })
    const { pulls, histories, took, ranks } = channelHistories([
      other,
      newer,
      older,
    ])
    expect(pulls).toEqual([newer, older, other])
    expect(histories.map(({ pulls }) => pulls)).toEqual([
      [newer, older],
      [other],
    ])
    expect(took.get(newer.id)).toEqual({ type: 'atLeast', count: 2 })
    expect(took.get(other.id)).toEqual({ type: 'atLeast', count: 1 })
    expect(ranks).toEqual([4, 2])
  })

  test('counts each S-Rank from the one before, and the oldest as a minimum', () => {
    const history = only(
      pullsOf(2, 42, { s: LYCAON }, 69, { s: ELLEN }, 79, { s: ELLEN }, 12)
    )
    expect(history.took).toEqual([
      { type: 'exact', count: 80 },
      { type: 'exact', count: 70 },
      { type: 'atLeast', count: 43 },
    ])
    expect(history.sRanks.at(-1)?.pull.itemId).toBe(LYCAON)
    expect(history.sinceS).toBe(12)
    expect(history.average).toEqual({ pulls: 75, sRanks: 2 })
  })

  test('has no average without an exact count', () => {
    expect(only(pullsOf(2, 42, { s: LYCAON })).average).toBeUndefined()
    const none = only(pullsOf(2, 7))
    expect(none).toMatchObject({ sRanks: [], sinceS: 7 })
    expect(none.average).toBeUndefined()
  })

  test('orders a ten-pull with several S-Ranks by ID, also across digits', () => {
    const tenPull = Array.from({ length: 10 }, (_, i) => ({
      id: String(9_999_995 + i),
      channelType: 2,
      itemId: [3, 7].includes(i) ? (i === 3 ? LYCAON : ELLEN) : 12001,
      rank: [3, 7].includes(i) ? 4 : 2,
      time: start,
    }))
    const shuffled = tenPull.map((_, i) => tenPull[(i * 7) % 10])
    const history = only(shuffled)
    expect(history.pulls).toEqual(tenPull.reverse())
    expect(history.sRanks.map(({ pull }) => pull.itemId)).toEqual([
      ELLEN,
      LYCAON,
    ])
    expect(history.took).toEqual([
      { type: 'exact', count: 4 },
      { type: 'atLeast', count: 4 },
    ])
    expect(history.sinceS).toBe(2)
  })

  test('compares IDs that are too large for numbers', () => {
    const [a, b] = ['1766000000000000042', '1766000000000000043'].map((id) => ({
      ...pullsOf(2, 1)[0],
      id,
    }))
    expect([a, b].sort(newestFirst)).toEqual([b, a])
    expect(newestFirst(a, a)).toBe(0)
  })

  test('gives no count across a gap, and leaves it out of the average', () => {
    const history = only(
      pullsOf(2, { s: LYCAON }, 90, { s: ELLEN }, 59, { s: ELLEN })
    )
    expect(history.took).toEqual([
      { type: 'exact', count: 60 },
      { type: 'unknown' },
      { type: 'atLeast', count: 1 },
    ])
    expect(history.average).toEqual({ pulls: 60, sRanks: 1 })
  })

  test('allows as many pulls as the guarantee of the channel', () => {
    const last = (type: number, before: number) =>
      only(pullsOf(type, { s: 1 }, before, { s: 1 })).took[0].type
    expect([last(2, 89), last(2, 90)]).toEqual(['exact', 'unknown'])
    expect([last(3, 79), last(3, 80)]).toEqual(['exact', 'unknown'])
    // Its guarantee isn't in the game's texts.
    expect(last(5, 200)).toBe('exact')
  })

  test('keeps channels and their reruns apart, Agents first', () => {
    const pulls = [1, 5, 103, 3, 102, 2, 9].flatMap((type) => pullsOf(type, 2))
    const histories = channelHistories(pulls).histories
    expect(histories.map((h) => h.channelType)).toEqual([
      2, 102, 3, 103, 5, 1, 9,
    ])
    expect(histories.every((h) => h.sinceS === 2)).toBe(true)
    expect(channelHistories([]).histories).toEqual([])
  })
})

describe('affordablePulls', () => {
  const items = [
    { id: 100, count: 3520 },
    { id: 110, count: 14 },
    { id: 111, count: 9 },
    { id: 112, count: 21 },
  ]
  const cost = (itemId: number, count = 1) => ({ cost: [{ itemId, count }] })

  test('adds what the Polychromes buy to the tapes', () => {
    expect(affordablePulls(cost(111), items)).toEqual({
      pulls: 31,
      tapeId: 111,
      tapes: 9,
      polychromes: 3520,
    })
    expect(affordablePulls(cost(110), items)?.pulls).toBe(36)
    const almost = [{ id: 100, count: 159 }]
    expect(affordablePulls(cost(111), almost)?.pulls).toBe(0)
  })

  test('buys no Boopons', () => {
    expect(affordablePulls(cost(112), items)).toEqual({
      pulls: 21,
      tapeId: 112,
      tapes: 21,
      polychromes: undefined,
    })
  })

  test('uses the price of the channel', () => {
    expect(affordablePulls(cost(111, 2), items)?.pulls).toBe(15)
  })

  test('tells none from unknown', () => {
    expect(affordablePulls(cost(111), [])?.pulls).toBe(0)
    expect(affordablePulls(cost(111), undefined)).toBeUndefined()
    expect(affordablePulls({ cost: [] }, items)).toBeUndefined()
    expect(affordablePulls(cost(111, 0), items)).toBeUndefined()
  })
})

describe('lostToUnfeatured', () => {
  const lost = pullsOf(2, 30, { s: LYCAON }, 19)
  const proof = (
    open = channel(),
    pulls = lost,
    channels: Channel[] = [open]
  ) =>
    lostToUnfeatured(open, channels, channelHistories(pulls).histories)?.itemId

  test('needs the last S-Rank to be unfeatured on the channels open now', () => {
    expect(proof()).toBe(LYCAON)
    expect(proof(channel({ featuredS: [LYCAON] }))).toBeUndefined()
    expect(proof(channel({ featuredS: [] }))).toBeUndefined()
    // It came before this channel, which may have had others featured.
    expect(proof(channel({ startsAt: start + 31 * 60 }))).toBeUndefined()
    expect(proof(channel({ startsAt: undefined }))).toBeUndefined()
  })

  test('minds the other open channels that share the history', () => {
    const other = channel({ id: 2002, featuredS: [LYCAON] })
    expect(proof(channel(), lost, [channel(), other])).toBeUndefined()
    const engines = channel({ id: 3001, type: 3, featuredS: [LYCAON] })
    expect(proof(channel(), lost, [channel(), engines])).toBe(LYCAON)
  })

  test("is silent if the game's count disagrees with the history", () => {
    expect(proof(channel({ pullsUntilS: 70 }))).toBeUndefined()
    expect(proof(channel(), lost.slice(0, -1))).toBeUndefined()
  })

  test('is silent without an S-Rank, a history or a featured one', () => {
    expect(proof(channel(), pullsOf(2, 19))).toBeUndefined()
    expect(proof(channel(), [])).toBeUndefined()
    for (const type of [1, 5, 102, 103])
      expect(
        proof(channel({ type }), pullsOf(type, { s: LYCAON }, 19))
      ).toBeUndefined()
  })

  test('knows the guarantee of W-Engines', () => {
    const open = channel({ type: 3, featuredS: [14119], pullsUntilS: 61 })
    expect(proof(open, pullsOf(3, { s: 14102 }, 19))).toBe(14102)
  })
})

test('timeLeft counts full days, then hours', () => {
  const day = 86_400
  expect(timeLeft(undefined, start)).toBeUndefined()
  expect(timeLeft(start + 6.9 * day, start)).toEqual({ unit: 'days', count: 6 })
  expect(timeLeft(start + day, start)).toEqual({ unit: 'days', count: 1 })
  expect(timeLeft(start + 90, start)).toEqual({ unit: 'hours', count: 1 })
  expect(timeLeft(start, start)).toBe('ended')
})

test('timeLeft has no countdown for a channel that stays open', () => {
  expect(timeLeft(start + 26_665 * 86_400, start)).toBe('permanent')
})

describe('pullItem', () => {
  test('knows Agents, W-Engines and Bangboo', () => {
    expect(pullItem(LYCAON)).toEqual({ kind: 'agent', key: 'Lycaon' })
    expect(pullItem(14102)).toEqual({ kind: 'wengine', key: 'SteelCushion' })
    expect(pullItem(54015)).toEqual({
      kind: 'bangboo',
      id: '54015',
      key: 'Snap',
    })
    expect(pullItem(54001)).toEqual({ kind: 'bangboo', id: '54001' })
  })

  test('says only what kind of item an unknown ID is', () => {
    const types = [1999, 14999, 54999, 100, 0].map((id) => {
      const item = pullItem(id)
      return item.kind === 'unknown' && item.type
    })
    expect(types).toEqual(['agent', 'wengine', 'bangboo', 'item', 'item'])
  })

  const read = (path: string) =>
    JSON.parse(readFileSync(join(__dirname, path), 'utf8'))
  const { bangboo } = read(
    '../../localization/assets/locales/en/page_pulls.json'
  )

  test('has the Bangboo names of the game data', () => {
    const rows = read('../../dm/HakushinData/bangboo.json')
    for (const [id, name] of Object.entries(bangboo))
      expect(rows[id].EN, id).toBe(name)
  })

  test('has a picture of every Bangboo that it names', () => {
    for (const id of Object.keys(bangboo)) {
      const item = pullItem(Number(id))
      const hasKey = item.kind === 'bangboo' && !!item.key
      // One with a key has its picture there, so it needs no second one.
      expect(!!otherBangbooIcon(id), id).toBe(!hasKey)
    }
  })
})
