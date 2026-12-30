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
  /** Buildup that the first Anomaly of each attribute needs, as in game */
  buildup: { physical: number; other: number }
  /** Each Anomaly raises the need for the next one of its attribute */
  growth: number
  /** Most raises */
  raises: number
  /** Members who can switch in with a Chain Attack during each Stun */
  chainAttacks: number
  /** How often an attack gives the chance to answer it, for example to parry */
  attackEveryMs: number
}

/**
 * Newborn Dead End Butcher in Deadly Assault, the enemy of all recorded fights.
 * In 135 of them, 17,583 Daze came before every Stun and buildup had these
 * steps. The Stun is the median of 424, on a clock that runs on while Chain
 * Attacks and Ultimates slow time down. Without them it lasts 12.2s.
 * https://assets.analytics.moe/runs/run_1793285730303_yqd51zn
 */
export const recordedEnemy: Enemy = {
  daze: 17582.7,
  stunMs: 16750,
  buildup: { physical: 4500, other: 3750 },
  growth: 1.02,
  raises: 9,
  // Never more than this in 402 of 403 Stuns with a listed switch
  chainAttacks: 3,
  // Players answered 1,144 attacks in 135 fights of about three minutes.
  attackEveryMs: 21000,
}

/** Miyabi's Frost builds up on its own and reacts with Ice. */
type Gauge = AttributeKey | 'frost'

const anomalyMs = (gauge: Gauge) => (gauge === 'frost' ? 20000 : 10000)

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
 */
export function trackEnemy(
  { daze: maxDaze, stunMs, buildup, growth, raises }: Enemy,
  withDecibels: ReadonlySet<CharacterKey> = new Set()
) {
  let daze = 0
  let stunnedUntil = 0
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
      const need =
        (gauge === 'physical' ? buildup.physical : buildup.other) *
        growth ** Math.min(state.count, raises)
      if (state.amount < need) return events
      state.amount = 0
      state.count++
      state.built = new Map()

      events.push(...settle(atMs))
      // Windswept stays apart from the other Anomalies, and only they Disorder.
      if (
        active &&
        atMs < active.to &&
        active.gauge !== gauge &&
        gauge !== 'wind' &&
        active.gauge !== 'wind'
      )
        events.push(
          ...deal(active.by, `disorderDmgInst_${active.gauge}`, at, {
            elapsedMs: elapsed(atMs - active.from, active.gauge),
          }),
          ...reward(owner, decibels.disorder, at)
        )
      const durationMs = anomalyMs(gauge)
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
      active = { gauge, from: at, to: at + durationMs, by: built, ready: at }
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
  withDecibels?: ReadonlySet<CharacterKey>
): ScheduledEvent[] {
  const tracker = trackEnemy(enemy, withDecibels)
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
