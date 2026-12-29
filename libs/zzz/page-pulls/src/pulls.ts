import type { AccountData, Pull } from '@zenless-companion/zzz/db'

export type Channel = NonNullable<AccountData['channels']>[number]
type Items = AccountData['items']

export const RANK_S = 4
const POLYCHROME = 100
/** What the game asks for a Master Tape (110) or an Encrypted one (111). */
export const POLYCHROMES_PER_TAPE = 160
const tapesForPolychromes = [110, 111]

/**
 * Pulls within which an S-Rank is guaranteed. In the game's texts, a featured
 * S-Rank costs at most 180 pulls for Agents and 160 for W-Engines, which are
 * two guarantees, and one on the Stable Channel at most 90. The texts don't say
 * it for Bangboo.
 */
export const hardPity = { 2: 90, 3: 80 } as const
const guarantee: Record<number, number | undefined> = {
  1: 90,
  ...hardPity,
  102: 90,
  103: 80,
}

const channelOrder = [2, 102, 3, 103, 5, 1]
export function compareChannelTypes(a: number, b: number) {
  const [i, j] = [a, b].map((type) => {
    const index = channelOrder.indexOf(type)
    return index < 0 ? channelOrder.length : index
  })
  return i - j || a - b
}

/** Newest first. The pulls of a ten-pull share a time. IDs exceed numbers. */
export function newestFirst(a: Pull, b: Pull) {
  return (
    b.time - a.time ||
    b.id.length - a.id.length ||
    (a.id < b.id ? 1 : a.id > b.id ? -1 : 0)
  )
}

/**
 * How many pulls an S-Rank took. The oldest one may have taken more than the
 * history shows. More than the guarantee allows means that pulls are missing.
 */
export type Took =
  | { type: 'exact' | 'atLeast'; count: number }
  | { type: 'unknown' }

export type SRank = { pull: Pull; took: Took }
export type ChannelHistory = {
  channelType: number
  /** Newest first, like `sRanks`. */
  pulls: Pull[]
  sRanks: SRank[]
  /** Pulls after the newest S-Rank, or all of them if there is none. */
  sinceS: number
  /** Over the S-Ranks with an exact count. */
  average?: { pulls: number; sRanks: number }
}

/** One sort for all tabs. Count from the oldest pull in each channel. */
export function channelHistories(records: readonly Pull[]) {
  const pulls = [...records].sort(newestFirst)
  const ranks = new Set<number>()
  const took = new Map<string, Took>()
  // Use one bar scale across channels, including S-Ranks beyond the first page.
  let highest = 1
  const byType = new Map<number, ChannelHistory>()
  for (let i = pulls.length - 1; i >= 0; i--) {
    const pull = pulls[i]
    const { channelType, rank } = pull
    ranks.add(rank)
    let history = byType.get(channelType)
    if (!history) {
      history = { channelType, pulls: [], sRanks: [], sinceS: 0 }
      byType.set(channelType, history)
    }
    history.pulls.push(pull)
    history.sinceS++
    if (rank !== RANK_S) continue
    const count = history.sinceS
    const limit = guarantee[channelType] ?? Number.POSITIVE_INFINITY
    const result: Took =
      count > limit
        ? { type: 'unknown' }
        : { type: history.sRanks.length ? 'exact' : 'atLeast', count }
    if (result.type !== 'unknown') highest = Math.max(highest, result.count)
    history.sRanks.push({ pull, took: result })
    took.set(pull.id, result)
    history.sinceS = 0
  }
  const histories = [...byType.values()].sort((a, b) =>
    compareChannelTypes(a.channelType, b.channelType)
  )
  for (const history of histories) {
    history.pulls.reverse()
    history.sRanks.reverse()
    let total = 0
    let exact = 0
    for (const { took } of history.sRanks) {
      if (took.type !== 'exact') continue
      total += took.count
      exact++
    }
    if (exact) history.average = { pulls: total / exact, sRanks: exact }
  }
  return {
    pulls,
    histories,
    highest,
    ranks: [...ranks].sort((a, b) => b - a),
    took,
  }
}

export type Affordable = {
  pulls: number
  tapeId: number
  tapes: number
  /** Unset if Polychromes don't buy this channel's tapes. */
  polychromes?: number
}

/** Undefined if the items or the price of a pull aren't known. */
export function affordablePulls(
  { cost }: Pick<Channel, 'cost'>,
  items: Items
): Affordable | undefined {
  if (!items || cost.length !== 1 || !cost[0].count) return undefined
  const [{ itemId: tapeId, count: price }] = cost
  const owned = (id: number) => items.find((item) => item.id === id)?.count ?? 0
  const tapes = owned(tapeId)
  const polychromes = tapesForPolychromes.includes(tapeId)
    ? owned(POLYCHROME)
    : undefined
  const bought = Math.floor((polychromes ?? 0) / POLYCHROMES_PER_TAPE)
  return {
    pulls: Math.floor((tapes + bought) / price),
    tapeId,
    tapes,
    polychromes,
  }
}

/**
 * The last S-Rank, if it proves that the next one will be the featured one.
 * The account data doesn't say so itself, so this needs all of:
 * - The S-Rank came from the channels open now, and none of them features it.
 * - The game's own count agrees that no S-Rank has come since.
 */
export function lostToUnfeatured(
  channel: Channel,
  channels: readonly Channel[],
  histories: readonly ChannelHistory[]
): Pull | undefined {
  // Reruns have a guarantee of their own, whose rules the data doesn't show.
  if (channel.type !== 2 && channel.type !== 3) return undefined
  const history = histories.find((h) => h.channelType === channel.type)
  const last = history?.sRanks[0]?.pull
  if (!last) return undefined
  if (history.sinceS + channel.pullsUntilS !== guarantee[channel.type])
    return undefined
  const isUnfeatured = channels
    .filter(({ type }) => type === channel.type)
    .every(
      ({ startsAt, featuredS }) =>
        startsAt !== undefined &&
        startsAt <= last.time &&
        featuredS.length &&
        !featuredS.includes(last.itemId)
    )
  return isUnfeatured ? last : undefined
}

export type TimeLeft =
  | { unit: 'days' | 'hours'; count: number }
  | 'ended'
  | 'permanent'

/** The game gives channels that stay open an end that is decades away. */
const permanentHours = 365 * 24

/** Undefined if the end isn't known. Both times in Unix seconds. */
export function timeLeft(
  endsAt: number | undefined,
  now: number
): TimeLeft | undefined {
  if (endsAt === undefined) return undefined
  const hours = (endsAt - now) / 3600
  if (hours <= 0) return 'ended'
  if (hours > permanentHours) return 'permanent'
  return hours < 24
    ? { unit: 'hours', count: Math.ceil(hours) }
    : { unit: 'days', count: Math.floor(hours / 24) }
}
