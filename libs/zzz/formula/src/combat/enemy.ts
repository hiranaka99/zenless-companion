import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { flavors } from '../data/char/yuzuhaFlavorMatch'
import type { FormulaRef } from '../persistence'
import { damageRef, skillOfRow } from './damageRef'
import {
  type Contributor,
  type Dealt,
  type Gauge,
  gaugeOf,
  isSparkles,
  luminize,
  maxVibrato,
  maxVoidflares,
  type Reaction,
  type Suffered,
  vibrato as vibratoAbloom,
  vortex,
} from './reactions'
import type {
  CombatEvent,
  CombatRecord,
  CombatResource,
  HitResult,
} from './replay'
import type { ScheduledEvent } from './rotation'

/** What it takes to Stun an enemy and to inflict Attribute Anomalies */
export type Enemy = {
  /**
   * Daze that Stuns the enemy. None builds up during a Stun. If it is infinite,
   * the enemy is Stunned whenever the played events say so.
   */
  daze: number
  stunMs: number
  /**
   * Buildup that each Anomaly of an attribute needs, as in game, from the first
   * one on. The last value stays.
   */
  buildup: Record<'physical' | 'wind' | 'other', readonly number[]>
  /** Members who can switch in with a Chain Attack during each Stun */
  chainAttacks: number
  /** How often an attack gives the chance to answer it, for example to parry */
  attackEveryMs: number
}

/** The rows of a boss in the game's table */
const usualBuildup = [
  3000, 3060, 3121, 3183, 3246, 3310, 3376, 3443, 3511, 3581,
]
const physicalBuildup = [
  3600, 3672, 3745, 3819, 3895, 3972, 4051, 4132, 4214, 4298,
]
/** The first two Windswepts come sooner. */
const windBuildup = [1500, 2700, ...usualBuildup.slice(2)]
/** What Deadly Assault makes of them */
const needed = (row: readonly number[]) => row.map((value) => value * 1.25)

/**
 * Newborn Dead End Butcher in Deadly Assault, the enemy of all recorded fights.
 * In 135 of them, 17,583 Daze came before every Stun and buildup had these
 * steps. The Stun is the median of 424, on a clock that runs on while Chain
 * Attacks and Ultimates slow time down. Without them it lasts 12.2s.
 * https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/FileCfg/MonsterElementAbnormalTemplateTb.json#L583-L757
 * https://assets.analytics.moe/runs/run_1793285730303_yqd51zn
 */
export const recordedEnemy: Enemy = {
  daze: 17582.7,
  stunMs: 16750,
  buildup: {
    physical: needed(physicalBuildup),
    wind: needed(windBuildup),
    other: needed(usualBuildup),
  },
  // Never more than this in 402 of 403 Stuns with a listed switch
  chainAttacks: 3,
  // Players answered 1,144 attacks in 135 fights of about three minutes.
  attackEveryMs: 21000,
}

/** What the builds of a squad do to the Anomalies on an enemy */
export type SquadAnomalies = {
  mindscapes: ReadonlyMap<CharacterKey, number>
  /** How long the Anomaly of a member lasts, in milliseconds */
  lasts: (gauge: Gauge, by: CharacterKey) => number
  /** Whether the member's build has this damage */
  deals: (dealt: Dealt) => boolean
  reactions: readonly { actor: CharacterKey; reaction: Reaction }[]
}

const usualMs = (gauge: Gauge) =>
  gauge === 'wind' ? 30000 : gauge === 'frost' ? 20000 : 10000
/** Without builds, everything lasts as long as usual and nothing reacts. */
const noSquad: SquadAnomalies = {
  mindscapes: new Map(),
  lasts: usualMs,
  deals: () => true,
  reactions: [],
}

const burnTickMs = 500
/**
 * Shock and Corruption deal damage when an attack hits. In 78 recorded fights,
 * Shock did so at most once a second, and only for heavy attacks and Vivian's
 * Prophecy. Corruption took 0.5s to 1.5s, however often the enemy was hit and
 * with whatever attack. Nothing in the game's files says why, so this is the
 * time that gives the recorded number of hits.
 */
const hitTicks: Partial<
  Record<Gauge, { everyMs: number; on?: (event: HitEvent) => boolean }>
> = {
  electric: {
    everyMs: 1000,
    on: ({ heavy, formula }) => !!heavy || formula.name === 'core_prophecy_dmg',
  },
  ether: { everyMs: 900 },
}

/**
 * Disorder counts the time left in whole seconds, or half seconds if its
 * Anomaly ticks that often.
 */
const elapsed = (ms: number, gauge: Gauge) => {
  const step = gauge === 'fire' || gauge === 'ether' ? 500 : 1000
  return Math.ceil(ms / step) * step
}

/** The formulas count buildup in hundreds. */
const buildupUnit = 100

/** Everyone who built the Anomaly up and can deal its damage, by how much */
function contributors(
  built: ReadonlyMap<CharacterKey, number>,
  gauge: Gauge
): Contributor[] {
  // Some Agents have a few hits of another attribute. The formulas only know
  // the Anomaly of their own.
  const able = [...built].filter(([owner]) => gaugeOf(owner) === gauge)
  const total = able.reduce((sum, [, amount]) => sum + amount, 0)
  // Leave out tiny parts, which only slow the replay down.
  const kept = able.filter(([, amount]) => amount >= 0.02 * total)
  const sum = kept.reduce((sum, [, amount]) => sum + amount, 0)
  return kept
    .map(([owner, amount]) => ({ owner, share: amount / sum }))
    .sort((a, b) => b.share - a.share)
}

/** Every teammate gets this part of all Decibels that a member gains. */
export const decibelsForTeammates = 0.5
/** For the member who causes it. An Anomaly gives this much only on a boss. */
const decibels = { anomaly: 170, disorder: 85, stun: 20 }

/** Velina gains Windbite at most this often. */
const windbiteEveryMs = 3000

/** Damage of an Anomaly, or of a reaction with one. No attack lands with it */
export const isAnomalyHit = ({ dim }: FormulaRef) =>
  dim === 'anomalyDmg' || dim === 'derivedDmg'

type HitEvent = Extract<CombatEvent, { type: 'hit' }>
type Active = Omit<Suffered, 'elapsedMs'> & { from: number; to: number }

/**
 * Follow the hits of a fight and report the Stuns and Anomalies that they cause,
 * the damage of those, and what they give. They start a millisecond after the
 * hit, so it doesn't profit from its own Stun.
 * @param withDecibels The members whose Decibels count
 */
export function trackEnemy(
  { daze: maxDaze, stunMs, buildup }: Enemy,
  withDecibels: ReadonlySet<CharacterKey> = new Set(),
  { mindscapes, lasts, deals, reactions }: SquadAnomalies = noSquad
) {
  let daze = 0
  let stunnedUntil = 0
  let stuns = 0
  const gauges = new Map<
    Gauge,
    { built: Map<CharacterKey, number>; amount: number; count: number }
  >()
  /** Windswept stays while others come and go. */
  let windswept: Active | undefined
  let active: (Active & { ready: number }) | undefined
  let windbite = { points: 0, ready: 0 }
  const withVelina = mindscapes.has('Velina')
  /** Who built the Anomalies behind the latest Voidflares up */
  let voidflares: (readonly Contributor[])[] = []
  /** Nangong Yu's stacks on a Stunned enemy, until they are cleared */
  let vibrato: number | undefined
  /** Yuzuha's Sweet Scare, and the Flavor Match since the first hit in it */
  let sweetScare: { to: number; match?: { gauge: Gauge; from: number } } = {
    to: 0,
  }
  const states = reactions.map(({ actor, reaction }) => ({
    actor,
    reaction,
    used: 0,
    ready: 0,
    stun: 0,
    left: 0,
  }))

  const place = (
    dealt: readonly Dealt[],
    atMs: number,
    creditTo?: CharacterKey
  ): ScheduledEvent[] =>
    dealt
      .filter(deals)
      .map((d) => ({ type: 'hit', atMs, ...(creditTo && { creditTo }), ...d }))
  const deal = (
    { by }: Pick<Suffered, 'by'>,
    row: string,
    atMs: number,
    {
      from,
      ...more
    }: { from?: 'burn' | 'flare' } & Pick<Dealt, 'elapsedMs' | 'creditTo'> = {}
  ) =>
    by.flatMap(({ owner, share }): ScheduledEvent[] =>
      // Sunbringer's Genesis Flare hits once where Burn ticks.
      from && (owner === 'Sunbringer') !== (from === 'flare')
        ? []
        : [
            {
              type: 'hit',
              atMs,
              owner,
              share,
              formula: damageRef(owner, row),
              ...more,
            },
          ]
    )
  const reward = (
    owner: CharacterKey,
    amount: number,
    atMs: number
  ): ScheduledEvent[] =>
    withDecibels.has(owner)
      ? [
          {
            type: 'gain',
            atMs,
            owner,
            key: 'decibels',
            amount,
            teammates: decibelsForTeammates,
          },
        ]
      : []
  /** Burn up to `until`. Later ticks need to know whether it was replaced. */
  function settle(until: number) {
    const events: ScheduledEvent[] = []
    if (active?.gauge !== 'fire') return events
    const end = Math.min(active.to, until)
    for (let at = active.from + burnTickMs; at <= end; at += burnTickMs)
      events.push(...deal(active, 'anomalyDmgInst', at, { from: 'burn' }))
    return events
  }
  /** What the enemy suffers from. Another Anomaly comes before Windswept */
  function suffered(atMs: number): Suffered | undefined {
    const now = [active, windswept].find((a) => a && atMs < a.to)
    return (
      now && {
        gauge: now.gauge,
        by: now.by,
        elapsedMs: elapsed(Math.max(0, atMs - now.from), now.gauge),
      }
    )
  }
  /** Nangong Yu clears Vibrato at four stacks or after the Stun. */
  function clearVibrato(atMs: number): ScheduledEvent[] {
    const now = suffered(atMs)
    if (!vibrato || !now) return []
    const events = place(vibratoAbloom(vibrato)(now), atMs + 1, 'NangongYu')
    vibrato = undefined
    return events
  }
  /** An Anomaly, Disorder or Abloom happened. */
  function addVibrato(atMs: number): ScheduledEvent[] {
    if (vibrato === undefined || atMs >= stunnedUntil) return []
    vibrato = Math.min(maxVibrato, vibrato + 1)
    return vibrato === maxVibrato ? clearVibrato(atMs) : []
  }

  /** Report the Flavor Match, which ends at the latest with this. */
  function endMatch(atMs: number): ScheduledEvent[] {
    const { match, to } = sweetScare
    if (!match) return []
    return [
      {
        type: 'effect',
        atMs: match.from,
        actor: 'Yuzuha',
        condition: 'flavorMatch',
        value: (flavors as readonly Gauge[]).indexOf(match.gauge) + 1,
        durationMs: Math.min(atMs, to) - match.from,
      },
    ]
  }

  /** The enemy gets an Anomaly. @param polarity It ignores buildup */
  function inflict(
    gauge: Gauge,
    built: ReadonlyMap<CharacterKey, number>,
    owner: CharacterKey,
    atMs: number,
    polarity = false
  ): ScheduledEvent[] {
    const at = atMs + 1
    const events = settle(atMs)
    const by = contributors(built, gauge)
    const old = active && atMs < active.to ? active : undefined
    // Another Anomaly on a Windswept enemy is Vortex. It takes the other one
    // away at once, whichever came first, and Windswept stays.
    const inWind = windswept && atMs < windswept.to ? windswept : undefined
    const other = gauge === 'wind' ? old : inWind && { gauge, by, from: at }
    const isVortex = !!other
    const [[builder] = [owner]] = [...built].sort((a, b) => b[1] - a[1])
    const anomaly: Active = {
      gauge,
      by,
      from: at,
      to: at + lasts(gauge, builder),
    }
    if (isVortex) {
      const windBy = (inWind ?? anomaly).by
      const spendsWindbite = windbite.points >= 2
      if (windBy[0]?.owner === 'Velina') {
        if (spendsWindbite) windbite = { ...windbite, points: 0 }
        else if (atMs >= windbite.ready)
          windbite = {
            points: windbite.points + 1,
            ready: atMs + windbiteEveryMs,
          }
      }
      const elapsedMs =
        gauge === 'wind' ? elapsed(at - other.from, other.gauge) : 0
      if (windBy.length)
        events.push(
          ...place(
            vortex({ ...other, elapsedMs }, windBy, {
              withVelina,
              spendsWindbite,
            }),
            at
          )
        )
      events.push(...reward(owner, decibels.disorder, at), ...addVibrato(atMs))
    } else if (old && (polarity || old.gauge !== gauge))
      events.push(
        ...deal(old, `disorderDmgInst_${old.gauge}`, at, {
          elapsedMs: elapsed(atMs - old.from, old.gauge),
          // It counts for whoever built the new Anomaly up the most, in 343 of
          // 371 recorded Disorders.
          creditTo: builder,
        }),
        ...reward(owner, decibels.disorder, at),
        ...addVibrato(atMs)
      )
    events.push(
      {
        type: 'anomaly',
        atMs: at,
        actor: builder,
        attribute: gauge === 'frost' ? 'ice' : gauge,
        durationMs:
          isVortex && gauge !== 'wind' ? 1 : anomaly.to - anomaly.from,
      },
      ...reward(owner, decibels.anomaly, at)
    )
    if (gauge === 'wind') {
      windswept = anomaly
      active = undefined
    } else active = isVortex ? undefined : { ...anomaly, ready: at }
    // Lumiflux Buildup isn't simulated. Remielle nearly always keeps some on
    // the enemy, so every Anomaly gives her a Voidflare.
    if (by.length) voidflares = [...voidflares, by].slice(-maxVoidflares)
    // These deal all of their damage at once.
    if (gauge === 'fire')
      events.push(...deal(anomaly, 'anomalyDmgInst', at, { from: 'flare' }))
    else if (!hitTicks[gauge])
      events.push(...deal(anomaly, 'anomalyDmgInst', at))
    events.push(...addVibrato(atMs))
    return events
  }

  function addDaze(amount: number, owner: CharacterKey, atMs: number) {
    if (atMs < stunnedUntil) return []
    daze += amount
    if (daze < maxDaze) return []
    const at = atMs + 1
    stun(at, stunMs)
    return [
      { type: 'stun', atMs: at, durationMs: stunMs } as const,
      ...reward(owner, decibels.stun, at),
    ]
  }
  function stun(atMs: number, durationMs: number) {
    stunnedUntil = atMs + durationMs
    stuns++
    daze = 0
    if (mindscapes.has('NangongYu')) vibrato = 0
  }

  /** What the kits let this attack do with the enemy's Anomaly */
  function react(event: HitEvent): ScheduledEvent[] {
    const { atMs, owner, formula, heavy, share = 1 } = event
    const at = atMs + 1
    return states.flatMap((state) => {
      const { actor, reaction } = state
      const { row, uses, everyMs = 0, perStun } = reaction
      if (
        owner !== actor ||
        !(row.includes(formula.name) || row.includes(skillOfRow(formula.name)))
      )
        return []
      if (uses) {
        state.used += share
        // Shares are rounded.
        if (state.used < uses * 0.98) return []
        state.used = Math.max(0, state.used - uses)
      } else if (!heavy) return []
      if (atMs < state.ready) return []
      if (perStun) {
        if (atMs >= stunnedUntil) return []
        if (state.stun !== stuns) {
          state.stun = stuns
          state.left = perStun
        }
        if (!state.left) return []
      }
      if ('assault' in reaction) {
        state.ready = atMs + everyMs
        return inflict('physical', new Map([[actor, 1]]), actor, atMs, true)
      }
      if ('sweetScareMs' in reaction) {
        const events = endMatch(at)
        sweetScare = { to: at + reaction.sweetScareMs }
        return events
      }
      if ('luminize' in reaction) {
        const dealt = voidflares.flatMap((by) =>
          by.map((part) => luminize(reaction.luminize, part))
        )
        if (reaction.spends) voidflares = []
        return place(dealt, at, actor)
      }
      const now = suffered(atMs)
      const events = now ? place(reaction.deal(now), at, actor) : []
      if (!events.length) return []
      state.ready = atMs + everyMs
      state.left--
      return [
        ...events,
        ...(reaction.decibels ? reward(actor, reaction.decibels, at) : []),
        ...addVibrato(atMs),
      ]
    })
  }

  return {
    /** @param onField The active member. Without it, the owner of the hit */
    hit(
      event: HitEvent,
      hit: HitResult,
      onField: CharacterKey = event.owner
    ): ScheduledEvent[] {
      const { atMs, owner, formula, creditTo = owner } = event
      // Only Disorders have any.
      if (isAnomalyHit(formula)) return addDaze(hit.daze ?? 0, creditTo, atMs)
      const events: ScheduledEvent[] = []
      const at = atMs + 1
      if (vibrato !== undefined && atMs >= stunnedUntil) {
        events.push(...clearVibrato(atMs))
        vibrato = undefined
      }
      if (active && atMs < active.to && atMs >= active.ready) {
        const ticks = hitTicks[active.gauge]
        if (ticks && (!ticks.on || ticks.on(event))) {
          events.push(...deal(active, 'anomalyDmgInst', at))
          active.ready = atMs + ticks.everyMs
        }
      }
      events.push(...addDaze(hit.daze ?? 0, owner, atMs))
      const inSweetScare = atMs < sweetScare.to
      const { match } = sweetScare
      const sparkles = isSparkles(formula)
      const attribute = sparkles
        ? (inSweetScare && match?.gauge) || 'physical'
        : hit.attribute
      const gauge = (
        owner === 'Miyabi' && attribute === 'ice' ? 'frost' : attribute
      ) as Gauge | undefined
      // The active Agent's first hit of their own attribute decides. The bomb
      // that inflicts Sweet Scare comes before that.
      if (
        inSweetScare &&
        !match &&
        owner === onField &&
        gauge === gaugeOf(owner) &&
        !sparkles &&
        skillOfRow(formula.name) !== 'BasicAttackHardCandyShot'
      )
        sweetScare.match = { gauge, from: at }
      events.push(...react(event))
      if (!hit.buildup || !gauge) return events
      const state = gauges.get(gauge) ?? {
        built: new Map<CharacterKey, number>(),
        amount: 0,
        count: 0,
      }
      gauges.set(gauge, state)
      const { built } = state
      const amount = hit.buildup * buildupUnit
      // They fill the bar, but don't count for the damage of the Anomaly.
      if (!sparkles) built.set(owner, (built.get(owner) ?? 0) + amount)
      state.amount += amount
      const needs =
        gauge === 'physical' || gauge === 'wind'
          ? buildup[gauge]
          : buildup.other
      if (state.amount < needs[Math.min(state.count, needs.length - 1)])
        return events
      state.amount = 0
      state.count++
      state.built = new Map()
      events.push(...inflict(gauge, built, owner, atMs))
      return events
    },
    /** A Stun that the hits don't cause */
    stun,
    /** What still happens after the last hit */
    end: () => [
      ...settle(Number.POSITIVE_INFINITY),
      ...endMatch(Number.POSITIVE_INFINITY),
    ],
  }
}

/** Everything that the hits of a replay cause */
export function enemyEvents(
  ledger: readonly (Pick<CombatRecord, 'event' | 'hit'> &
    Partial<Pick<CombatRecord, 'active'>>)[],
  enemy: Enemy,
  withDecibels?: ReadonlySet<CharacterKey>,
  squad?: SquadAnomalies
): ScheduledEvent[] {
  const tracker = trackEnemy(enemy, withDecibels, squad)
  const events = ledger.flatMap(({ event, hit, active }) => {
    if (event.type === 'stun' && enemy.daze === Number.POSITIVE_INFINITY)
      tracker.stun(event.atMs, event.durationMs)
    return event.type === 'hit' && hit ? tracker.hit(event, hit, active) : []
  })
  return [...events, ...tracker.end()]
}

/** The members of a rotation whose Decibels count */
export const decibelOwners = (resources: readonly CombatResource[] = []) =>
  new Set(
    resources.flatMap(({ owner, key }) => (key === 'decibels' ? [owner] : []))
  )
