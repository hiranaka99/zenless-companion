import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { DamageType } from '../data/util'
import type { Enemy } from './enemy'
import { sameRow } from './kitRules'
import type { CombatEvent, CombatResource, CombatTrial } from './replay'

/** Milliseconds, with the range that the evidence allows when it isn't exact */
export type Timing = number | { ms: number; min: number; max: number }

type Untimed<E> = E extends CombatEvent ? Omit<E, 'atMs'> : never

/** Everything except the inputs, which come from the steps */
export type ScheduledEvent = Untimed<
  Exclude<CombatEvent, { type: 'swap' | 'action' }>
> & { atMs: Timing }

/**
 * The part of the uses that have something. If it depends on whether the same
 * action, or one of its row, comes right before and after, there is one for uses
 * alone, and for the first, any in between and the last of several in a row.
 */
export type Chance = number | readonly [number, number, number, number]

/** Something that repeats without a button press, such as the hits of a turret */
export type BackgroundEvent = {
  event: Untimed<Extract<CombatEvent, { type: 'hit' | 'gain' }>>
  everyMs: number
  /** Only during a Stun, or only outside of one */
  stunned?: boolean
}

/** A reusable action. Rotations are plain JSON, so they can be saved or shared */
export type RotationAction = {
  actor: CharacterKey
  /** What kind of skill it is, for effects that react to it */
  kind?: DamageType
  /** Earliest next input by the same member */
  durationMs: Timing
  /** Earliest swap, if the member can leave before they finish */
  swapMs?: Timing
  costs?: Readonly<Record<string, number>>
  cooldownMs?: number
  /**
   * Times count from the start of the action. They still happen after a swap.
   * With `whileActing`, they need the action to last that long. With `chance`,
   * only this part of the uses has them.
   */
  events: readonly (ScheduledEvent & { whileActing?: true; chance?: Chance })[]
} & (
  | { timing: 'measured'; source: string }
  | { timing: 'assumed'; source?: string }
)

export type RotationStep =
  /**
   * `forMs` cuts the action short, or holds it for longer. `costs` replaces
   * those of the action.
   */
  | {
      action: string
      forMs?: Timing
      costs?: Readonly<Record<string, number>>
    }
  | { swap: CharacterKey }
  | { waitMs: Timing }

export type Rotation = {
  active: CharacterKey
  resources?: readonly CombatResource[]
  actions: Readonly<Record<string, RotationAction>>
  steps: readonly RotationStep[]
  /** Times to play the steps. Defaults to 1 */
  loops?: number
  /** Defaults to the end of the last step */
  durationMs?: number
  /** On the rotation's own clock, for example Stun windows */
  events?: readonly ScheduledEvent[]
  background?: readonly BackgroundEvent[]
  /**
   * Work out the Stuns, Anomalies and Disorders from the hits. Leave them out of
   * `events` then.
   */
  enemy?: Enemy
  /**
   * Time the effects of gear and kits from what happens. Without it, effects
   * need their own events or stay as they were saved.
   */
  timeEffects?: boolean
}

/** Which end of a range to use, by the path of the timing in the rotation */
export type TimingChoice = (path: string) => 'ms' | 'min' | 'max'

export type PlayedStep = {
  /** Position in `steps` */
  index: number
  loop: number
  atMs: number
}

export type CompiledRotation = {
  trial: CombatTrial
  steps: PlayedStep[]
  /** The position in `steps` here that caused each trial event, if any did */
  origins: (number | undefined)[]
  /** Events at or after the end, which the replay doesn't count */
  cutOff: CombatEvent[]
  /** Used actions whose timing nobody measured */
  assumed: string[]
  /** Paths of the used timings that have a range */
  ranges: string[]
}

function check(valid: boolean, message: string): asserts valid {
  if (!valid) throw new Error(message)
}

const validMs = (ms: number) => Number.isSafeInteger(ms) && ms >= 0

/** Longest pause between two uses in a row */
export const rowGapMs = 1000

/** Whether two uses in a row go on with each other */
export const goesOnWith = (id: string, next?: string) =>
  id === next ||
  (!!next && sameRow.some((ids) => ids.includes(id) && ids.includes(next)))

/** Which one of a `Chance` counts */
export const placeInRow = (before: boolean, after: boolean) =>
  before ? (after ? 2 : 3) : after ? 1 : 0

/**
 * Whether something that a part of the uses has happens in one of them. It is
 * spread evenly, and the first use has what most of them have.
 * @param use Counts from 0
 * @param inPlace The same, but only counts uses with this `place`
 */
export function happens(chance: Chance = 1, use = 0, place = 0, inPlace = use) {
  const [part, count] =
    typeof chance === 'number' ? [chance, use] : [chance[place], inPlace]
  return Math.floor((count + 1) * part + 0.5) > Math.floor(count * part + 0.5)
}

/** Counts the uses of every action, for `happens` */
export function countUses() {
  const uses = new Map<string, number>()
  const count = (id: string) => {
    const before = uses.get(id) ?? 0
    uses.set(id, before + 1)
    return before
  }
  return (id: string, place: number) =>
    [count(id), place, count(`${id} ${place}`)] as const
}

/** Turn actions and steps into the explicit history that the replay takes. */
export function compileRotation(
  rotation: Rotation,
  choose: TimingChoice = () => 'ms'
): CompiledRotation {
  const { active, resources, actions, steps, loops = 1 } = rotation
  check(Number.isSafeInteger(loops) && loops >= 1, 'Invalid number of loops')
  const ranges = new Set<string>()
  const assumed = new Set<string>()
  function resolve(timing: Timing, path: string) {
    if (typeof timing === 'number') {
      check(validMs(timing), `Invalid timing: ${path}`)
      return timing
    }
    const { ms, min, max } = timing
    check(
      [ms, min, max].every(validMs) && min <= ms && ms <= max,
      `Invalid timing: ${path}`
    )
    if (min < max) ranges.add(path)
    return timing[choose(path)]
  }

  const scheduled: { event: CombatEvent; origin?: number }[] = []
  function schedule(
    events: RotationAction['events'],
    from: number,
    path: string,
    origin?: number,
    lengthMs = Number.POSITIVE_INFINITY,
    use: ReturnType<ReturnType<typeof countUses>> = [0, 0, 0]
  ) {
    for (const [i, { whileActing, chance, ...event }] of events.entries()) {
      const after = resolve(event.atMs, `${path}.events.${i}.atMs`)
      if ((whileActing && after >= lengthMs) || !happens(chance, ...use))
        continue
      const atMs = from + after
      scheduled.push({ event: { ...event, atMs } as CombatEvent, origin })
    }
  }
  // These come first on a tie, so a window covers the hits at its start.
  schedule(rotation.events ?? [], 0, 'rotation')

  const played: PlayedStep[] = []
  const busyUntil = new Map<CharacterKey, number>()
  const usesOf = countUses()
  /** Whether the action of a step goes on with the next one */
  function isRepeated(loop: number, index: number) {
    const { action } = steps[index] as { action: string }
    let paused = 0
    for (let at = index + 1; at < steps.length * (loops - loop); at++) {
      const i = at % steps.length
      const next = steps[i]
      if ('action' in next) return goesOnWith(action, next.action)
      if ('swap' in next) return false
      paused += resolve(next.waitMs, `steps.${i}.waitMs`)
      if (paused > rowGapMs) return false
    }
    return false
  }
  let repeats = false
  /** Earliest swap, and earliest other input */
  let canSwap = 0
  let canAct = 0
  for (let loop = 0; loop < loops; loop++)
    for (const [index, step] of steps.entries()) {
      const origin = played.length
      if ('swap' in step) {
        played.push({ index, loop, atMs: canSwap })
        scheduled.push({
          event: { type: 'swap', to: step.swap, atMs: canSwap },
          origin,
        })
        // A member who left early finishes before they can act again.
        canAct = Math.max(canSwap, busyUntil.get(step.swap) ?? 0)
        continue
      }
      const atMs = canAct
      played.push({ index, loop, atMs })
      if ('waitMs' in step) {
        canAct += resolve(step.waitMs, `steps.${index}.waitMs`)
        canSwap = canAct
        continue
      }
      const key = step.action
      const action = Object.hasOwn(actions, key) ? actions[key] : undefined
      if (!action) throw new Error(`Unknown action: ${key}`)
      const { actor, kind, cooldownMs, timing, source } = action
      const { costs = action.costs } = step
      check(
        timing === 'assumed' || !!source?.trim(),
        `Measured timing needs a source: ${key}`
      )
      if (timing === 'assumed') assumed.add(key)
      const path = `actions.${key}`
      const durationMs =
        step.forMs === undefined
          ? resolve(action.durationMs, `${path}.durationMs`)
          : resolve(step.forMs, `steps.${index}.forMs`)
      const swapMs =
        action.swapMs === undefined
          ? durationMs
          : resolve(action.swapMs, `${path}.swapMs`)
      scheduled.push({
        event: { type: 'action', actor, key, kind, costs, cooldownMs, atMs },
        origin,
      })
      const repeated = repeats
      repeats = isRepeated(loop, index)
      const use = usesOf(key, placeInRow(repeated, repeats))
      schedule(action.events, atMs, path, origin, durationMs, use)
      canAct = atMs + durationMs
      canSwap = Math.min(canAct, atMs + swapMs)
      busyUntil.set(actor, canAct)
    }

  const { durationMs = canAct } = rotation
  check(validMs(durationMs) && durationMs > 0, 'Invalid rotation duration')
  const stuns = scheduled.flatMap(({ event }) =>
    event.type === 'stun'
      ? [{ from: event.atMs, to: event.atMs + event.durationMs }]
      : []
  )
  for (const { event, everyMs, stunned } of rotation.background ?? []) {
    check(validMs(everyMs) && everyMs > 0, 'Invalid background interval')
    for (let atMs = everyMs; atMs < durationMs; atMs += everyMs)
      if (
        stunned === undefined ||
        stunned === stuns.some(({ from, to }) => from <= atMs && atMs < to)
      )
        scheduled.push({ event: { ...event, atMs } })
  }
  const inTime = scheduled
    .filter(({ event }) => event.atMs < durationMs)
    .sort((a, b) => a.event.atMs - b.event.atMs)
  return {
    trial: {
      active,
      durationMs,
      resources,
      events: inTime.map(({ event }) => event),
    },
    steps: played,
    origins: inTime.map(({ origin }) => origin),
    cutOff: scheduled
      .filter(({ event }) => event.atMs >= durationMs)
      .map(({ event }) => event),
    assumed: [...assumed],
    ranges: [...ranges],
  }
}
