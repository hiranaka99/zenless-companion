import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { decibelOwners, enemyEvents } from './enemy'
import {
  conditionId,
  type OwnedCondition,
  type squadReplayer,
} from './formulas'
import { kitFollowUps } from './kitRules'
import { type Contribution, contributionKey } from './replay'
import {
  type CompiledRotation,
  compileRotation,
  type Rotation,
  type ScheduledEvent,
  type TimingChoice,
} from './rotation'
import { type OwnedRule, timeEffects } from './timeEffects'

type Replayer = ReturnType<typeof squadReplayer>

export type RotationResult = ReturnType<Replayer['replay']> &
  Omit<CompiledRotation, 'trial'> & {
    /** The played step that the replay stopped at */
    failedStep?: CompiledRotation['steps'][number]
    /**
     * Conditions that nothing timed, if the rotation asked for it. They stayed
     * as they were saved for the whole rotation. `held` lists the active ones.
     */
    untimed?: Pick<OwnedCondition, 'actor' | 'sheet' | 'condition'>[]
    /** Stuns, Anomalies and Disorders that the hits caused */
    caused?: readonly ScheduledEvent[]
    /** Whether `caused` fits the hits exactly. Without it, it is close */
    settled?: boolean
  }

/** `percent` is missing when there was nothing before. */
export type Change = {
  before: number
  after: number
  change: number
  percent?: number
}

/** Something that could move the Stuns, Anomalies or actions of the history */
export type ScheduleShift = Change &
  (
    | { kind: 'daze' }
    | { kind: 'buildup'; attribute: string }
    | { kind: 'resource'; owner: CharacterKey; key: string }
  )

export type TimingCheck = {
  /** `all`, or the path of the one timing that moved */
  path: string
  end: 'min' | 'max'
} & ({ change: number } | { reason: string })

export type RotationComparison = {
  before: RotationResult
  after: RotationResult
} & (
  | { status: 'unavailable'; reasons: string[] }
  | {
      /**
       * What the second build does to the squad's damage. `unclear` means that
       * the answer depends on timings that the rotation only knows as a range.
       */
      status: 'higher' | 'lower' | 'equal' | 'unclear'
      damage: Change
      agents: (Change & { owner: CharacterKey })[]
      /** Every changed row, largest first. They add up to the total change */
      rows: (Change & Pick<Contribution, 'owner' | 'formula' | 'attribute'>)[]
      timing: TimingCheck[]
      /** Smallest and largest change over the timings that could be played */
      range: { min: number; max: number }
      shifts: ScheduleShift[]
    }
)

/** Enough for fights of several minutes. Most need three or four */
const maxPasses = 12

/**
 * With an `enemy`, the hits decide when it is Stunned, and that changes the hits.
 * So play the rotation again with the Stuns and Anomalies of the last pass until
 * they stay the same.
 */
export function replayRotation(
  replayer: Replayer,
  rotation: Rotation,
  choose?: TimingChoice,
  guess: readonly ScheduledEvent[] = []
): RotationResult {
  const { enemy, events = [] } = rotation
  if (!enemy) return playRotation(replayer, rotation, choose)
  let caused = guess
  const withDecibels = decibelOwners(rotation.resources)
  for (let pass = 1; ; pass++) {
    const result = playRotation(
      replayer,
      { ...rotation, events: [...events, ...caused] },
      choose
    )
    const next = enemyEvents(
      result.ledger,
      enemy,
      withDecibels,
      replayer.anomalies()
    )
    const settled = JSON.stringify(next) === JSON.stringify(caused)
    if (settled || pass === maxPasses) return { ...result, caused, settled }
    caused = next
  }
}

function playRotation(
  { conditions, replay }: Replayer,
  rotation: Rotation,
  choose?: TimingChoice
): RotationResult {
  const { trial: played, ...rest } = compileRotation(rotation, choose)
  let compiled = rest
  let trial = played
  let timed: OwnedRule[] = []
  let untimed: RotationResult['untimed']
  if (rotation.timeEffects) {
    const byHand = new Set(
      trial.events.flatMap((e) =>
        e.type === 'effect'
          ? [conditionId(e)]
          : e.type === 'hit'
            ? (e.settings ?? []).map(conditionId)
            : []
      )
    )
    const open = conditions().filter((c) => !byHand.has(conditionId(c)))
    timed = open.flatMap((c) => (c.rule ? [{ ...c, rule: c.rule }] : []))
    untimed = open.flatMap(({ actor, sheet, condition, rule }) =>
      rule ? [] : [{ actor, sheet, condition }]
    )
    const { origins, ...withEffects } = timeEffects(
      trial,
      compiled.origins,
      timed,
      kitFollowUps,
      rotation.enemy?.bangboo
    )
    trial = withEffects.trial
    compiled = { ...compiled, origins }
  }
  const result = replay(trial, timed)
  const origin = result.failure && compiled.origins[result.failure.index]
  return {
    ...result,
    ...compiled,
    ...(untimed && { untimed }),
    ...(origin !== undefined && { failedStep: compiled.steps[origin] }),
  }
}

/** Float noise from adding the same hits in another order isn't a difference. */
const same = (a: number, b: number) =>
  Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b))

function change(before: number, after: number): Change {
  const change = same(before, after) ? 0 : after - before
  return {
    before,
    after,
    change,
    ...(before && { percent: (100 * change) / before }),
  }
}

/** Every key of either side, with 0 where one lacks it */
function paired<T>(
  before: readonly T[],
  after: readonly T[],
  key: (item: T) => string,
  value: (item: T) => number
) {
  const pairs = new Map<string, { item: T; before: number; after: number }>()
  for (const [side, items] of [
    ['before', before],
    ['after', after],
  ] as const)
    for (const item of items) {
      const name = key(item)
      const pair = pairs.get(name) ?? { item, before: 0, after: 0 }
      pair[side] += value(item)
      pairs.set(name, pair)
    }
  return [...pairs.values()].map(({ item, before, after }) => ({
    item,
    ...change(before, after),
  }))
}

function shiftsOf(before: RotationResult, after: RotationResult) {
  const hits = ({ ledger }: RotationResult) =>
    ledger.flatMap(({ hit }) => (hit ? [hit] : []))
  const [a, b] = [hits(before), hits(after)]
  const shifts: ScheduleShift[] = [
    ...paired(
      a,
      b,
      () => 'daze',
      (hit) => hit.daze ?? 0
    ).map(({ item: _, ...rest }) => ({ kind: 'daze' as const, ...rest })),
    ...paired(
      a,
      b,
      (hit) => hit.attribute ?? 'unknown',
      (hit) => hit.buildup ?? 0
    ).map(({ item, ...rest }) => ({
      kind: 'buildup' as const,
      attribute: item.attribute ?? 'unknown',
      ...rest,
    })),
    ...paired(
      before.balances,
      after.balances,
      ({ owner, key }) => `${owner}:${key}`,
      ({ current }) => current
    ).map(({ item: { owner, key }, ...rest }) => ({
      kind: 'resource' as const,
      owner,
      key,
      ...rest,
    })),
  ]
  return shifts.filter((shift) => shift.change)
}

/** Play the same rotation with two builds of one squad. */
export function compareRotation(
  rotation: Rotation,
  before: Replayer,
  after: Replayer
): RotationComparison {
  const squad = ({ members }: Replayer) => [...members].sort().join()
  if (squad(before) !== squad(after))
    throw new Error('Expected two builds of the same squad')

  const play = (choose?: TimingChoice) => ({
    before: replayRotation(before, rotation, choose),
    after: replayRotation(after, rotation, choose),
  })
  const failures = (runs: ReturnType<typeof play>) =>
    (['before', 'after'] as const).flatMap((side) => {
      const { failure } = runs[side]
      return failure ? [`${side}: ${failure.reason}`] : []
    })
  const main = play()
  const reasons = failures(main)
  if (reasons.length) return { ...main, status: 'unavailable', reasons }

  const { ranges } = main.before
  const paths = ranges.length > 1 ? ['all', ...ranges] : ranges
  const timing = paths.flatMap((path) =>
    (['min', 'max'] as const).map((end): TimingCheck => {
      const runs = play((p) => (path === 'all' || p === path ? end : 'ms'))
      const reasons = failures(runs)
      return reasons.length
        ? { path, end, reason: reasons.join(', ') }
        : {
            path,
            end,
            change: change(runs.before.damage, runs.after.damage).change,
          }
    })
  )
  const damage = change(main.before.damage, main.after.damage)
  const changes = [
    damage.change,
    ...timing.flatMap((t) => ('change' in t ? [t.change] : [])),
  ]
  const settled =
    timing.every((t) => 'change' in t) &&
    new Set(changes.map(Math.sign)).size === 1
  return {
    ...main,
    status: !settled
      ? 'unclear'
      : damage.change > 0
        ? 'higher'
        : damage.change < 0
          ? 'lower'
          : 'equal',
    damage,
    agents: paired(
      main.before.agents,
      main.after.agents,
      (agent) => agent.owner,
      (agent) => agent.damage
    ).map(({ item: { owner }, ...rest }) => ({ owner, ...rest })),
    rows: paired(
      main.before.breakdown,
      main.after.breakdown,
      (row) => contributionKey(row.owner, row.formula, row.attribute),
      (row) => row.damage
    )
      .filter((row) => row.change)
      .map(({ item: { owner, formula, attribute }, ...rest }) => ({
        owner,
        formula,
        attribute,
        ...rest,
      }))
      .sort((a, b) => Math.abs(b.change) - Math.abs(a.change)),
    timing,
    range: { min: Math.min(...changes), max: Math.max(...changes) },
    shifts: shiftsOf(main.before, main.after),
  }
}
