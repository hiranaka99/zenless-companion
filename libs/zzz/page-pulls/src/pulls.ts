import type { AccountData, Pull } from '@zenless-companion/zzz/db'

export type Channel = NonNullable<AccountData['channels']>[number]
type Items = AccountData['items']

export const RANK_S = 4
/** Features nobody, so it shows the Master Tape that its pulls cost. */
export const STABLE_CHANNEL = 1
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
const guarantee: Record<number, number | undefined> = {
  1: 90,
  2: 90,
  3: 80,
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

function channelHistory(channelType: number, pulls: Pull[]): ChannelHistory {
  const limit = guarantee[channelType] ?? Number.POSITIVE_INFINITY
  const sRanks: SRank[] = []
  let count = 0
  for (const pull of [...pulls].reverse()) {
    count++
    if (pull.rank !== RANK_S) continue
    const type = sRanks.length ? 'exact' : 'atLeast'
    sRanks.push({
      pull,
      took: count > limit ? { type: 'unknown' } : { type, count },
    })
    count = 0
  }
  const exact = sRanks.flatMap(({ took }) =>
    took.type === 'exact' ? took.count : []
  )
  return {
    channelType,
    pulls,
    sRanks: sRanks.reverse(),
    sinceS: count,
    average: exact.length
      ? {
          pulls: exact.reduce((sum, n) => sum + n, 0) / exact.length,
          sRanks: exact.length,
        }
      : undefined,
  }
}

export function channelHistories(pulls: readonly Pull[]): ChannelHistory[] {
  const byType = new Map<number, Pull[]>()
  for (const pull of [...pulls].sort(newestFirst)) {
    const channel = byType.get(pull.channelType)
    if (channel) channel.push(pull)
    else byType.set(pull.channelType, [pull])
  }
  return [...byType]
    .sort(([a], [b]) => compareChannelTypes(a, b))
    .map(([type, pulls]) => channelHistory(type, pulls))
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
