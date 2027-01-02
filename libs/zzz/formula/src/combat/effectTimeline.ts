import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { getConditional } from '../conditionalUtil'
import type { Sheet } from '../data/util'
import { countedResources, enemyEvents } from './enemy'
import {
  conditionId,
  type OwnedCondition,
  type squadReplayer,
} from './formulas'
import { kitFollowUps } from './kitRules'
import type { RotationResult } from './playRotation'
import {
  type AnomalyStrength,
  type CombatEvent,
  type CombatRecord,
  type CombatResult,
  contributionKey,
  type HitResult,
  same,
} from './replay'
import type { Rotation, ScheduledEvent } from './rotation'

/** An effect of a kit or worn gear, and when it was on */
export type TimedEffect = {
  /** Who owns or wears it */
  actor: CharacterKey
  sheet: Sheet
  condition: string
  /** The only member who has it, if not everyone whom it affects */
  onlyFor?: CharacterKey
  /** Which one, for an effect with several choices, by its value */
  choice?: number
  /** Most stacks that the build allows. 1 for effects without any */
  max: number
  /** In order and without overlaps. The value counts stacks */
  periods: { atMs: number; endMs: number; value: number }[]
  /**
   * What the squad's damage loses without it, in the same rotation. Effects
   * multiply each other, so these don't add up. Rows of one condition, such as
   * those of its choices or members, all have the damage of the condition.
   */
  damage: number
  /** What else it raised. Those can be the point of an effect without damage */
  raises: ('daze' | 'buildup' | 'energy')[]
}

type EffectEvent = Extract<CombatEvent, { type: 'effect' }>
type HitEvent = Extract<CombatEvent, { type: 'hit' }>

/** Another event of the same effect replaces its value and end */
function periodsOf(events: readonly EffectEvent[], durationMs: number) {
  const periods: TimedEffect['periods'] = []
  for (const { atMs, value, durationMs: ms } of events) {
    const endMs = Math.min(durationMs, atMs + ms)
    const last = periods.at(-1)
    if (last && last.endMs >= atMs) {
      if (last.value === value) {
        last.endMs = endMs
        continue
      }
      last.endMs = atMs
      if (last.atMs === atMs) periods.pop()
    }
    periods.push({ atMs, endMs, value })
  }
  return periods
}

function maxOf({ sheet, condition, mindscape, rule }: OwnedCondition) {
  if (!rule || 'while' in rule) return 1
  if (getConditional(sheet, condition)?.type !== 'num') return 1
  const { before, max = 1 } = rule
  return before && mindscape < before.mindscape ? before.max : max
}

const changes = (a: HitResult, b: HitResult) =>
  !same(a.damage, b.damage) ||
  !same(a.daze ?? 0, b.daze ?? 0) ||
  !same(a.buildup ?? 0, b.buildup ?? 0) ||
  !!a.strength?.some((stat, i) => !same(stat, b.strength?.[i] ?? 0))

/** Whether an Agent only attacks by themselves while their effect is on */
const lastsWith = (
  { actor, sheet, condition }: OwnedCondition,
  event: CombatEvent
) =>
  event.type === 'hit' &&
  !!event.automatic &&
  event.owner === actor &&
  sheet === actor &&
  !!kitFollowUps[actor]?.some(
    (f) => 'while' in f && f.while === condition && f.row === event.formula.name
  )

/** What a replay had of everything that an effect can raise */
function totalsOf({ ledger, balances }: CombatResult) {
  const total = (amount: (hit: HitResult) => number | undefined) =>
    ledger.reduce((sum, { hit }) => sum + ((hit && amount(hit)) ?? 0), 0)
  return {
    daze: total((hit) => hit.daze),
    buildup: total((hit) => hit.buildup),
    energy: balances.reduce(
      (sum, { key, generated }) => sum + (key === 'energy' ? generated : 0),
      0
    ),
  }
}

/**
 * The damage that attacks have caused earlier, by who, what and when. Several of
 * one Anomaly can land at once, so they count up.
 */
function keptHits(events: readonly (CombatEvent | ScheduledEvent)[]) {
  const seen = new Map<string, number>()
  const found = new Map<string, HitEvent>()
  for (const event of events as readonly CombatEvent[]) {
    if (event.type !== 'hit') continue
    const { atMs, owner, creditTo, formula, built, stored } = event
    if (!built && stored === undefined) continue
    const id = [atMs, owner, creditTo, built?.by, formula.name].join()
    const count = seen.get(id) ?? 0
    seen.set(id, count + 1)
    found.set(`${id}:${count}`, event)
  }
  return found
}

/** How the damage of a hit in `keptHits` changes with what earlier hits gave */
function keptRatio(before: HitEvent, after?: HitEvent) {
  // Without anything stored, there is no Emberburst.
  if (before.stored !== undefined)
    return before.stored ? (after?.stored ?? 0) / before.stored : 1
  const [from, to] = [before.built?.strength, after?.built?.strength]
  if (!from || !to) return 1
  // Damage is proportional to each part of the strength.
  return from.reduce((ratio, v, i) => (v ? (ratio * to[i]) / v : ratio), 1)
}

/**
 * When the timed effects of kits and gear were on in a replay, and what they
 * were worth. Leaves out those that made no difference, such as the ones of a
 * Mindscape that the build lacks. To tell, it plays the same events again
 * without each of them.
 */
export function effectTimeline(
  {
    conditions,
    replay,
    anomalies,
  }: Pick<
    ReturnType<typeof squadReplayer>,
    'conditions' | 'replay' | 'anomalies'
  >,
  {
    active,
    resources,
    enemy,
  }: Pick<Rotation, 'active' | 'resources' | 'enemy'>,
  {
    ledger,
    elapsedMs: durationMs,
  }: Pick<RotationResult, 'ledger' | 'elapsedMs'>
): TimedEffect[] {
  // A buff to Energy Regen can pay for an action. Without costs, the actions
  // don't stop at the first one that the squad can't afford.
  const events = ledger.map(({ event }): CombatEvent => {
    if (event.type !== 'action') return event
    const { costs: _, ...free } = event
    return free
  })
  const timed = conditions().filter(({ rule }) => rule)
  const play = (events: readonly CombatEvent[]) =>
    replay({ active, durationMs, resources, events }, timed)
  const base = play(events)
  const totals = totalsOf(base)

  const counted = countedResources(resources)
  const keptFrom = (ledger: readonly CombatRecord[]) =>
    keptHits(enemy ? enemyEvents(ledger, enemy, counted, anomalies()) : [])
  const kept = keptFrom(base.ledger)
  const keys = Array.from(
    keptHits(events),
    ([key, event]) => [event as CombatEvent, key] as const
  )

  /**
   * Some attacks only exist during an effect, like Jane's Onslaught in Passion.
   * Goes on without those that can't be played.
   */
  function playable(events: readonly CombatEvent[]) {
    for (;;) {
      const result = play(events)
      const { failure } = result
      if (!failure) return result
      const { index, event } = failure
      const rowOf = (e: CombatEvent) =>
        e.type === 'hit' ? contributionKey(e.owner, e.formula) : e
      const failed = rowOf(event)
      events = events.filter((e, i) => i < index || rowOf(e) !== failed)
    }
  }

  /**
   * Anomalies and Embermark keep what earlier attacks gave them, so those have
   * to happen without the effect too. Daze and buildup stay, and with them the
   * times of everything that they cause.
   * @returns The damage that this adds to a replay without the effect
   */
  function keptDamage(played: ReadonlyMap<CombatEvent, HitResult | undefined>) {
    if (!kept.size) return 0
    const latest = new Map<CharacterKey, AnomalyStrength>()
    const now = keptFrom(
      base.ledger.map((record) => {
        const { event, hit } = record
        if (event.type !== 'hit' || !hit) return record
        // A left out attack still builds up, with the stats of the one before.
        const { damage = 0, strength = latest.get(event.owner) } =
          played.get(event) ?? {}
        if (strength) latest.set(event.owner, strength)
        return {
          ...record,
          hit: {
            ...hit,
            damage,
            ...(hit.strength && { strength: strength ?? hit.strength }),
          },
        }
      })
    )
    return keys.reduce((sum, [event, key]) => {
      const hit = played.get(event)
      const before = kept.get(key)
      if (!hit || !before) return sum
      return sum + hit.damage * (keptRatio(before, now.get(key)) - 1)
    }, 0)
  }

  /** @returns undefined if it made no difference */
  function worth(
    owned: OwnedCondition
  ): Pick<TimedEffect, 'damage' | 'raises'> | undefined {
    const id = conditionId(owned)
    const rest = events.filter((e) =>
      e.type === 'effect' ? conditionId(e) !== id : !lastsWith(owned, e)
    )
    const without = playable(rest)
    const played = new Map(without.ledger.map(({ event, hit }) => [event, hit]))
    const isSame = ({ event, hit }: CombatRecord) => {
      const now = played.get(event)
      return !hit || (!!now && !changes(hit, now))
    }
    if (
      base.ledger.every(isSame) &&
      without.balances.every(({ generated }, i) =>
        same(generated, base.balances[i].generated)
      )
    )
      return undefined
    const damage = without.damage + keptDamage(played)
    const less = totalsOf(without)
    return {
      damage: same(base.damage, damage) ? 0 : base.damage - damage,
      raises: (['daze', 'buildup', 'energy'] as const).filter(
        (key) => totals[key] > less[key] && !same(totals[key], less[key])
      ),
    }
  }

  return timed.flatMap((owned) => {
    const { actor, sheet, condition } = owned
    const id = conditionId(owned)
    const own = events.filter(
      (e) => e.type === 'effect' && conditionId(e) === id
    ) as EffectEvent[]
    // The Anomalies themselves are events of their own.
    if (!own.length || sheet === 'anomaly') return []
    const gives = worth(owned)
    if (!gives) return []
    const members = new Set(own.map(({ onlyFor }) => onlyFor))
    const isList = getConditional(sheet, condition)?.type === 'list'
    return [...members].flatMap((onlyFor) => {
      const periods = periodsOf(
        own.filter((e) => e.onlyFor === onlyFor),
        durationMs
      )
      const effect = {
        actor,
        sheet,
        condition,
        ...(onlyFor && { onlyFor }),
        max: maxOf(owned),
        ...gives,
      }
      if (!isList) return [{ ...effect, periods }]
      return [...new Set(periods.map((p) => p.value))].map((choice) => ({
        ...effect,
        choice,
        periods: periods
          .filter((p) => p.value === choice)
          .map((p) => ({ ...p, value: 1 })),
      }))
    })
  })
}
