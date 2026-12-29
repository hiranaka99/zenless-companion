import {
  allDiscSlotKeys,
  type CharacterKey,
  discMaxLevel,
  maxLevel,
} from '@zenless-companion/zzz/consts'
import type {
  AccountData,
  ICachedCharacter,
  ICachedDisc,
  ServerKey,
  WeeklyHunts,
} from '@zenless-companion/zzz/db'

export type RosterAgent = Pick<
  ICachedCharacter,
  'key' | 'level' | 'mindscape' | 'equippedDiscs' | 'equippedWengine'
>
type Gear = Pick<RosterAgent, 'equippedDiscs' | 'equippedWengine'>

export function gearOf({ equippedDiscs, equippedWengine }: Gear) {
  const discs = allDiscSlotKeys.filter((slot) => equippedDiscs[slot]).length
  const hasWengine = !!equippedWengine
  return {
    discs,
    hasWengine,
    complete: hasWengine && discs === allDiscSlotKeys.length,
  }
}

export const isReady = (agent: RosterAgent) =>
  agent.level === maxLevel && gearOf(agent).complete

/** The Agent used last, then the ones with gear reminders, then the others. */
export function orderRoster<Agent extends RosterAgent>(
  agents: readonly Agent[],
  lastUsed?: CharacterKey,
  skipped?: ReadonlySet<CharacterKey>
): Agent[] {
  const rank = (agent: Agent) => {
    if (agent.key === lastUsed) return 0
    return skipped?.has(agent.key) || gearOf(agent).complete ? 2 : 1
  }
  return [...agents].sort((a, b) => rank(a) - rank(b))
}

export type GearFact =
  | { kind: 'needGear'; agents: CharacterKey[] }
  | { kind: 'lowDiscs'; count: number; agents: CharacterKey[] }
  | { kind: 'geared'; count: number }

/** What to do next about gear. Agents with a higher level come first. */
export function gearFact(
  roster: readonly RosterAgent[],
  discs: readonly Pick<ICachedDisc, 'location' | 'level' | 'rarity'>[]
): GearFact | undefined {
  if (!roster.length) return undefined
  const byLevel = [...roster].sort((a, b) => b.level - a.level)
  const lacking = byLevel.filter((agent) => !gearOf(agent).complete)
  if (lacking.length)
    return { kind: 'needGear', agents: lacking.map(({ key }) => key) }

  const tracked = new Set(roster.map(({ key }) => key))
  const low = discs.filter(
    ({ location, level, rarity }) =>
      location && tracked.has(location) && level < discMaxLevel[rarity]
  )
  if (!low.length) return { kind: 'geared', count: roster.length }
  const owners = new Set(low.map(({ location }) => location))
  return {
    kind: 'lowDiscs',
    count: low.length,
    agents: byLevel.map(({ key }) => key).filter((key) => owners.has(key)),
  }
}

const polychrome = 100
const encryptedMasterTape = 111
const batteryCharge = 501
/**
 * In Polychromes:
 * https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/FileCfg/GachaQuickBuyTemplateTb.json#L8-L12
 */
const tapePrice = 160
const agentChannel = 2

export type PullFact = {
  /** Pulls until an S-Rank is guaranteed. */
  pulls: number
  /** Undefined if the items are unknown. */
  affordable?: number
  /** In Unix seconds. It can be in the past. */
  endsAt?: number
}

export function pullFact(
  { channels, items }: AccountData,
  now: number
): PullFact | undefined {
  // The open channel that ends first, or else the one that ended last.
  const [channel] = (channels ?? [])
    .filter(({ type }) => type === agentChannel)
    .sort((a, b) => {
      const [endA, endB] = [
        a.endsAt ?? Number.POSITIVE_INFINITY,
        b.endsAt ?? Number.POSITIVE_INFINITY,
      ]
      if (endA === endB) return 0
      if (endA > now !== endB > now) return endA > now ? -1 : 1
      return endA > now ? endA - endB : endB - endA
    })
  if (!channel) return undefined
  const owned = (id: number) => items?.find((i) => i.id === id)?.count ?? 0
  return {
    pulls: channel.pullsUntilS,
    affordable:
      items &&
      owned(encryptedMasterTape) + Math.floor(owned(polychrome) / tapePrice),
    endsAt: channel.endsAt,
  }
}

/**
 * "When Battery Charge is lower than 240, recover 1 Battery Charge every 6
 * minutes." Items can raise it to 1,000.
 * https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/TextMap/TextMap_ENTemplateTb.json#L156491
 */
export const batteryCap = 240
const batterySeconds = 360
const week = 7 * 86_400

export type BatteryFact =
  | { kind: 'filling'; charge: number; fullAt: number }
  | { kind: 'full'; fullAt: number }
  /** It was already full when the game reported it. */
  | { kind: 'wasFull'; charge: number }

export function batteryFact(
  { items, updatedAt }: AccountData,
  now: number
): BatteryFact | undefined {
  const battery = items?.find(({ id }) => id === batteryCharge)
  if (!battery) return undefined
  const { count, recoveredAt } = battery
  // After a week the player has most likely used it, unseen by this app.
  const readAt = updatedAt ?? recoveredAt
  if (readAt === undefined || now - readAt > week) return undefined
  if (count >= batteryCap) return { kind: 'wasFull', charge: count }
  if (recoveredAt === undefined) return undefined

  const fullAt = recoveredAt + (batteryCap - count) * batterySeconds
  if (fullAt <= now) return { kind: 'full', fullAt }
  const recovered = Math.floor((now - recoveredAt) / batterySeconds)
  return { kind: 'filling', charge: count + Math.max(recovered, 0), fullAt }
}

/**
 * What the player can still use until midnight: the charge of now and what
 * recovers until then. Undefined if the charge is unknown.
 */
export function batteryToday(
  account: AccountData,
  now: number
): number | undefined {
  const battery = batteryFact(account, now)
  if (!battery) return undefined
  const charge = battery.kind === 'full' ? batteryCap : battery.charge
  const midnight = new Date(now * 1000).setHours(24, 0, 0, 0) / 1000
  // Keep the progress toward the next point while the Battery is filling.
  if (battery.kind === 'filling')
    return batteryCap + Math.floor((midnight - battery.fullAt) / batterySeconds)
  return charge + Math.floor((midnight - now) / batterySeconds)
}

/**
 * Hours from UTC, without summer time. The week starts on Monday at 4:00 there:
 * https://game8.co/games/Zenless-Zone-Zero/archives/460247
 * https://www.gfinityesports.com/article/zenless-zone-zero-reset-time-daily-weekly
 */
const serverOffset: Record<ServerKey, number> = {
  america: -5,
  europe: 1,
  asia: 8,
}
const resetHour = 4

/** The next weekly reset, in Unix seconds. */
export function nextWeeklyReset(server: ServerKey, now: number): number {
  // 1970 began on a Thursday, so its first Monday is 4 days later.
  const first = 4 * 86_400 + (resetHour - serverOffset[server]) * 3600
  return first + (Math.floor((now - first) / week) + 1) * week
}

/** The server that is most likely for a time zone, in minutes from UTC. */
export function likelyServer(offset: number): ServerKey {
  if (offset <= -120) return 'america'
  return offset < 300 ? 'europe' : 'asia'
}

/**
 * The fights done this week. Undefined for a player who never ticked one, as
 * nothing is known then.
 */
export function huntsDone(
  hunts: WeeklyHunts | undefined,
  now: number
): number | undefined {
  return hunts && (hunts.resetsAt > now ? hunts.done : 0)
}

export type Duration = { unit: 'day' | 'hour' | 'minute'; count: number }

/** The time between two moments in its largest unit, rounded down. */
export function durationBetween(a: number, b: number): Duration {
  const seconds = Math.abs(a - b)
  if (seconds >= 86_400)
    return { unit: 'day', count: Math.floor(seconds / 86_400) }
  if (seconds >= 3600)
    return { unit: 'hour', count: Math.floor(seconds / 3600) }
  return { unit: 'minute', count: Math.max(Math.floor(seconds / 60), 1) }
}
