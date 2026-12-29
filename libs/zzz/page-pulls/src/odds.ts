import {
  type Channel,
  type ChannelHistory,
  hardPity,
  lostToUnfeatured,
} from './pulls'

type Limited = keyof typeof hardPity
export type Goal = {
  copies: number
  /** Pulls since the last S-Rank on this channel. */
  pity: number
  guaranteed: boolean
}

/**
 * Regular limited channels, ZZZ 3.4. The per-pull soft pity curve is an
 * estimate from GGanalysis. HoYoverse publishes no such curve.
 * https://gachafans.com/zzz/guides/signal-search-and-pity
 */
export const modelSource =
  'https://github.com/OneBST/GGanalysis/blob/6cde240a15c00087238657121321f57c8e3835b5/GGanalysis/games/zenless_zone_zero/gacha_model.py#L64-L87'

const rates = {
  2: { base: 0.006, soft: 74, featured: 0.5 },
  3: { base: 0.01, soft: 65, featured: 0.75 },
}

/** Concurrent channels of the same type share pity. Ignore contradictory counts. */
export function importedPity(
  type: Limited,
  channels: readonly Channel[],
  histories: readonly ChannelHistory[],
  now: number
) {
  const open = channels.filter(
    (c) =>
      c.type === type &&
      (c.startsAt === undefined || c.startsAt <= now) &&
      (c.endsAt === undefined || c.endsAt > now)
  )
  const channel = open[0]
  if (!channel) return undefined
  const { pullsUntilS } = channel
  if (
    pullsUntilS < 1 ||
    pullsUntilS > hardPity[type] ||
    open.some((c) => c.pullsUntilS !== pullsUntilS)
  )
    return undefined
  return {
    pity: hardPity[type] - pullsUntilS,
    guaranteed: !!lostToUnfeatured(channel, channels, histories),
  }
}

// Index n holds the probability of finishing on exactly the nth pull.
function untilS(type: Limited, pity: number) {
  const { base, soft } = rates[type]
  const chances = [0]
  let remaining = 1
  for (let pull = pity + 1; pull < hardPity[type]; pull++) {
    const rate = base + Math.max(0, pull - soft + 1) * 0.06
    chances.push(remaining * rate)
    remaining *= 1 - rate
  }
  chances.push(remaining)
  return chances
}

/** Add independent pull costs, keeping all possible splits of the budget. */
function combine(a: number[], b: number[]): number[] {
  const sum = Array<number>(a.length + b.length - 1).fill(0)
  for (let i = 0; i < a.length; i++) {
    if (!a[i]) continue
    for (let j = 0; j < b.length; j++) sum[i + j] += a[i] * b[j]
  }
  return sum
}

function addChannel(total: number[], type: Limited, goal: Goal) {
  const fresh = untilS(type, 0)
  const { featured } = rates[type]
  // After a miss, the next S-Rank is featured and starts from zero pity.
  const afterFirst = fresh.map((p, i) => (i ? p * (1 - featured) : featured))
  for (let copy = 0; copy < goal.copies; copy++) {
    const next = copy === 0 ? untilS(type, goal.pity) : fresh
    const cost =
      copy === 0 && goal.guaranteed ? next : combine(next, afterFirst)
    total = combine(total, cost)
  }
  return total
}

export function targetOdds(pulls: number, agent: Goal, wengine: Goal) {
  const distribution = addChannel(addChannel([1], 2, agent), 3, wengine)
  const worstCase = distribution.length - 1
  const chance =
    pulls >= worstCase
      ? 1
      : distribution.slice(0, pulls + 1).reduce((sum, p) => sum + p, 0)
  return { chance: Math.min(1, chance), worstCase }
}
