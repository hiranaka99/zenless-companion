import {
  allDiscSlotKeys,
  type CharacterKey,
  discMaxLevel,
  isCharacterKey,
} from '@zenless-companion/zzz/consts'
import type {
  AccountData,
  ICachedCharacter,
  ICachedDisc,
  ServerKey,
} from '@zenless-companion/zzz/db'
// The entry point of `dm` reads files, so it can't run in a browser.
// biome-ignore lint/style/noRestrictedImports: only the ID map
import characterIds from '../../dm/src/dm/character/characterIdMap.json'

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

const newFor = 14 * 86_400

/** The Agents obtained in the past two weeks, as far as the game's data says. */
export function newAgents(
  { agents }: AccountData,
  now: number
): Set<CharacterKey> {
  const keys: Record<string, string> = characterIds
  return new Set(
    (agents ?? [])
      .filter(({ obtainedAt }) => now - obtainedAt < newFor)
      .map(({ id }) => keys[id])
      .filter((key) => isCharacterKey(key))
  )
}

/**
 * The Agents that the player seems to be building, the new ones first and then
 * by level. An old one without any gear is most likely benched, unless nobody
 * has gear yet.
 */
export function builtAgents<Agent extends RosterAgent>(
  roster: readonly Agent[],
  fresh: ReadonlySet<CharacterKey>,
  skipped: readonly CharacterKey[] = []
): Agent[] {
  const hasGear = (agent: Agent) => {
    const { discs, hasWengine } = gearOf(agent)
    return hasWengine || discs > 0
  }
  const nobodyHasGear = !roster.some(hasGear)
  return roster
    .filter(
      (agent) =>
        !skipped.includes(agent.key) &&
        (nobodyHasGear || hasGear(agent) || fresh.has(agent.key))
    )
    .sort(
      (a, b) =>
        Number(fresh.has(b.key)) - Number(fresh.has(a.key)) || b.level - a.level
    )
}

/** The Agent used last, then the ones that need gear, then the others. */
export function orderRoster<Agent extends RosterAgent>(
  agents: readonly Agent[],
  needGear: readonly CharacterKey[],
  lastUsed?: CharacterKey
): Agent[] {
  const rank = ({ key }: Agent) => {
    if (key === lastUsed) return -1
    const index = needGear.indexOf(key)
    return index < 0 ? needGear.length : index
  }
  return [...agents].sort((a, b) => rank(a) - rank(b))
}

export type GearFact =
  | {
      kind: 'needGear'
      agents: CharacterKey[]
      /** Whether the first one has no W-Engine, which a search needs. */
      needsWengine: boolean
    }
  | { kind: 'lowDiscs'; count: number; agents: CharacterKey[] }
  | { kind: 'geared'; count: number }

/** What to do next about the gear of the Agents being built, in their order. */
export function gearFact(
  roster: readonly RosterAgent[],
  discs: readonly Pick<ICachedDisc, 'location' | 'level' | 'rarity'>[]
): GearFact | undefined {
  if (!roster.length) return undefined
  const lacking = roster.filter((agent) => !gearOf(agent).complete)
  if (lacking.length)
    return {
      kind: 'needGear',
      agents: lacking.map(({ key }) => key),
      needsWengine: !gearOf(lacking[0]).hasWengine,
    }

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
    agents: roster.map(({ key }) => key).filter((key) => owners.has(key)),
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

export { huntsDone } from '@zenless-companion/zzz/db'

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

export const factKeys = ['farm', 'gear', 'pulls', 'battery'] as const
export type FactKey = (typeof factKeys)[number]

/** How close the end of a channel has to be to come before anything else. */
const channelSoon = 2 * 86_400
const batterySoon = 2 * 3600

/**
 * The fact that can wait the least. A channel that ends doesn't come back, a
 * full Battery wastes its recovery, and the rest can also be done tomorrow.
 */
export function leadFact(
  {
    canFarm,
    gear,
    pulls,
    battery,
  }: {
    canFarm: boolean
    gear?: GearFact
    pulls?: PullFact
    battery?: BatteryFact
  },
  updatedAt: number | undefined,
  now: number
): FactKey | undefined {
  if (
    pulls?.affordable !== 0 &&
    pulls?.endsAt !== undefined &&
    pulls.endsAt > now &&
    pulls.endsAt - now <= channelSoon
  )
    return 'pulls'
  // After a day, the player has most likely used some of it.
  const isRecent = updatedAt !== undefined && now - updatedAt < 86_400
  if (
    battery &&
    isRecent &&
    (battery.kind === 'wasFull' || battery.fullAt - now <= batterySoon)
  )
    return 'battery'
  if (canFarm) return 'farm'
  if (gear && gear.kind !== 'geared') return 'gear'
  if (pulls) return 'pulls'
  if (battery) return 'battery'
  return gear && 'gear'
}
