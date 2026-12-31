import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { getConditional } from '../conditionalUtil'
import type { Sheet } from '../data/util'
import type { RotationResult } from './compare'
import {
  conditionId,
  type OwnedCondition,
  type squadReplayer,
} from './formulas'
import {
  type CombatEvent,
  type CombatRecord,
  type CombatResource,
  type HitResult,
  same,
} from './replay'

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
}

type EffectEvent = Extract<CombatEvent, { type: 'effect' }>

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

/**
 * When the timed effects of kits and gear were on in a replay. Leaves out those
 * that made no difference, such as the ones of a Mindscape that the build lacks.
 * To tell, it plays the same events again without each of them.
 */
export function effectTimeline(
  { conditions, replay }: ReturnType<typeof squadReplayer>,
  {
    active,
    resources,
  }: { active: CharacterKey; resources?: readonly CombatResource[] },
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
  const hits = new Map(base.ledger.map(({ event, hit }) => [event, hit]))

  function matters(id: string) {
    const without = play(
      events.filter((e) => e.type !== 'effect' || conditionId(e) !== id)
    )
    // Some attacks only exist during an effect.
    if (without.failure) return true
    const differs = ({ event, hit }: CombatRecord) => {
      const known = hits.get(event)
      return !!hit && !!known && changes(known, hit)
    }
    return (
      without.ledger.some(differs) ||
      without.balances.some(
        ({ generated }, i) => !same(generated, base.balances[i].generated)
      )
    )
  }

  return timed.flatMap((owned) => {
    const { actor, sheet, condition } = owned
    const id = conditionId(owned)
    const own = events.filter(
      (e) => e.type === 'effect' && conditionId(e) === id
    ) as EffectEvent[]
    // The Anomalies themselves are events of their own.
    if (!own.length || sheet === 'anomaly' || !matters(id)) return []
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
