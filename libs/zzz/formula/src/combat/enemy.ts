import type { AttributeKey, CharacterKey } from '@zenless-companion/zzz/consts'
import { lookupFormulaRef } from '../formulaRef'
import { damageRef } from './damageRef'
import type {
  CombatEvent,
  CombatRecord,
  CombatResource,
  HitResult,
} from './replay'
import type { ScheduledEvent } from './rotation'

/** What it takes to Stun an enemy and to inflict Attribute Anomalies */
export type Enemy = {
  /** Daze that Stuns the enemy. None builds up during a Stun */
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

/** Miyabi's Frost builds up on its own and reacts with Ice. */
type Gauge = AttributeKey | 'frost'

const anomalyMs = (gauge: Exclude<Gauge, 'wind'>) =>
  gauge === 'frost' ? 20000 : 10000

/** Burn does damage by itself. These two do it when an attack hits. */
const hitTicks: Partial<Record<Gauge, number>> = { electric: 1000, ether: 500 }
const burnTickMs = 500

/**
 * Disorder counts the time left in whole seconds, or half seconds if its
 * Anomaly ticks that often.
 */
const elapsed = (ms: number, gauge: Gauge) => {
  const step = gauge === 'fire' || gauge === 'ether' ? 500 : 1000
  return Math.ceil(ms / step) * step
}

const hasRow = (owner: CharacterKey, name: string) =>
  !!lookupFormulaRef({ sheet: owner, name, dim: 'anomalyDmg' })

type Contributor = { owner: CharacterKey; share: number }

/** The formulas count buildup in hundreds. */
const buildupUnit = 100

/** Everyone who built the Anomaly up and can deal its damage, by how much */
function contributors(
  built: ReadonlyMap<CharacterKey, number>,
  row: string
): Contributor[] {
  const able = [...built].filter(([owner]) => hasRow(owner, row))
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

type HitEvent = Extract<CombatEvent, { type: 'hit' }>

/**
 * Follow the hits of a fight and report the Stuns, Anomalies and Disorders that
 * they cause, and what those give. They start a millisecond after the hit, so it
 * doesn't profit from its own Stun.
 * @param withDecibels The members whose Decibels count
 * @param windsweptMs How long Windswept lasts, with what the squad adds
 */
export function trackEnemy(
  { daze: maxDaze, stunMs, buildup }: Enemy,
  withDecibels: ReadonlySet<CharacterKey> = new Set(),
  windsweptMs = 30000
) {
  let daze = 0
  let stunnedUntil = 0
  let windsweptUntil = 0
  const gauges = new Map<
    Gauge,
    { built: Map<CharacterKey, number>; amount: number; count: number }
  >()
  let active:
    | {
        gauge: Gauge
        from: number
        to: number
        by: ReadonlyMap<CharacterKey, number>
        ready: number
      }
    | undefined
  const deal = (
    by: ReadonlyMap<CharacterKey, number>,
    row: string,
    atMs: number,
    { elapsedMs, from }: { elapsedMs?: number; from?: 'burn' | 'flare' } = {}
  ) =>
    contributors(by, row).flatMap(({ owner, share }): ScheduledEvent[] =>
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
              ...(elapsedMs !== undefined && { elapsedMs }),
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
      events.push(...deal(active.by, 'anomalyDmgInst', at, { from: 'burn' }))
    return events
  }

  return {
    hit({ atMs, owner, formula }: HitEvent, hit: HitResult): ScheduledEvent[] {
      if (formula.dim === 'anomalyDmg') return []
      const events: ScheduledEvent[] = []
      const at = atMs + 1
      if (active && atMs < active.to && atMs >= active.ready) {
        const everyMs = hitTicks[active.gauge]
        if (everyMs) {
          events.push(...deal(active.by, 'anomalyDmgInst', at))
          active.ready = atMs + everyMs
        }
      }
      if (atMs >= stunnedUntil) {
        daze += hit.daze ?? 0
        if (daze >= maxDaze) {
          events.push(
            { type: 'stun', atMs: at, durationMs: stunMs },
            ...reward(owner, decibels.stun, at)
          )
          stunnedUntil = at + stunMs
          daze = 0
        }
      }
      const { attribute } = hit
      if (!hit.buildup || !attribute) return events
      const gauge = (
        owner === 'Miyabi' && attribute === 'ice' ? 'frost' : attribute
      ) as Gauge
      const state = gauges.get(gauge) ?? {
        built: new Map<CharacterKey, number>(),
        amount: 0,
        count: 0,
      }
      gauges.set(gauge, state)
      const { built } = state
      const amount = hit.buildup * buildupUnit
      built.set(owner, (built.get(owner) ?? 0) + amount)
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

      events.push(...settle(atMs))
      // Another Anomaly on a Windswept enemy is Vortex. It takes the other one
      // away at once, whichever came first, and Windswept stays.
      const vortex = gauge !== 'wind' && atMs < windsweptUntil
      if (
        active &&
        atMs < active.to &&
        active.gauge !== gauge &&
        gauge !== 'wind' &&
        !vortex
      )
        events.push(
          ...deal(active.by, `disorderDmgInst_${active.gauge}`, at, {
            elapsedMs: elapsed(atMs - active.from, active.gauge),
          }),
          ...reward(owner, decibels.disorder, at)
        )
      const durationMs =
        gauge === 'wind' ? windsweptMs : vortex ? 1 : anomalyMs(gauge)
      if (gauge === 'wind') windsweptUntil = at + windsweptMs
      const [first] = [...built].sort((a, b) => b[1] - a[1])
      events.push(
        {
          type: 'anomaly',
          atMs: at,
          actor: first[0],
          attribute: gauge === 'frost' ? 'ice' : gauge,
          durationMs,
        },
        ...reward(owner, decibels.anomaly, at)
      )
      active =
        gauge === 'wind' || vortex
          ? undefined
          : { gauge, from: at, to: at + durationMs, by: built, ready: at }
      // These deal all of their damage at once.
      if (gauge === 'fire')
        events.push(...deal(built, 'anomalyDmgInst', at, { from: 'flare' }))
      else if (!hitTicks[gauge])
        events.push(...deal(built, 'anomalyDmgInst', at))
      return events
    },
    /** What still happens after the last hit */
    end: () => settle(Number.POSITIVE_INFINITY),
  }
}

/** Everything that the hits of a replay cause */
export function enemyEvents(
  ledger: readonly Pick<CombatRecord, 'event' | 'hit'>[],
  enemy: Enemy,
  withDecibels?: ReadonlySet<CharacterKey>,
  windsweptMs?: number
): ScheduledEvent[] {
  const tracker = trackEnemy(enemy, withDecibels, windsweptMs)
  const events = ledger.flatMap(({ event, hit }) =>
    event.type === 'hit' && hit ? tracker.hit(event, hit) : []
  )
  return [...events, ...tracker.end()]
}

/** The members of a rotation whose Decibels count */
export const decibelOwners = (resources: readonly CombatResource[] = []) =>
  new Set(
    resources.flatMap(({ owner, key }) => (key === 'decibels' ? [owner] : []))
  )
