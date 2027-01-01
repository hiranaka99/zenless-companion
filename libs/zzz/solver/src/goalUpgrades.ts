import { notEmpty } from '@zenless-companion/common/util'
import {
  allDiscSlotKeys,
  type CharacterKey,
  type DiscSetKey,
  discMaxLevel,
} from '@zenless-companion/zzz/consts'
import type {
  ICachedDisc,
  OptimizationGoal,
  StatFilter,
} from '@zenless-companion/zzz/db'
import {
  FourthStatOdds,
  forEachRoll,
  isBetter,
  remainingRolls,
} from './discRolls'
import { getEligibleEquipment, mayUseDisc, mayUseGearOf } from './eligibility'
import { scoreTolerance } from './tolerance'
import {
  createSlotEvaluator,
  getUpgradeDiscs,
  scoreInBatches,
  type Upgrade,
  type UpgradeSetup,
} from './upgrades'

type DiscGoal = Pick<OptimizationGoal, 'filters' | 'minimum'>
export function findGoalUpgrades(
  setup: UpgradeSetup,
  discs: readonly ICachedDisc[],
  goal: DiscGoal,
  signal: AbortSignal
) {
  return scoreInBatches(setup, discs, signal, (build) =>
    createGoalDiscScorer(build, goal)
  )
}

export type DiscUpgrade = Upgrade & {
  swap: {
    value: number
    blocked?: DiscUpgrade['blocked']
    missedLimits?: StatFilter[]
    lostSet?: { key: DiscSetKey; count: number }
    meetsGoal?: boolean
  }
  /** Bounds and averages cover all rolls. Both chances count eligible builds only. */
  eligibleBest?: number
  /** The goal minimum can be met even if the equipped build is stronger. */
  fourthGoalChances?: Upgrade['fourthChances']
  meetsGoal?: boolean
  goalChance?: number
  blocked?: 'level' | 'sets' | 'main' | 'limits' | 'engine'
  /** The build already missed this filter, so it doesn't block the Swap. */
  unfinished?: 'sets' | 'main'
}

export type GoalUpgrade = DiscUpgrade & {
  meetsGoal: boolean
  swap: { meetsGoal: boolean }
} & ({ kind: 'rolled'; goalChance: number } | { kind: 'unknown' | 'exact' })

// Unlike a full Search the fixed build can have empty slots. With rainbow
// enabled only explicit set requirements apply, and a four can meet both.
function setRequirements({
  allowRainbow,
  setFilter2,
  setFilter4,
}: DiscGoal['filters']) {
  const four = !allowRainbow || setFilter4.length ? 4 : 0
  const two = !allowRainbow || setFilter2.length ? 2 : 0
  // Trading a finished set for a piece of the other one is a step back.
  const finished = (pieces: number) => (pieces ? pieces + 1 : 0)
  const fits = (sets: readonly DiscSetKey[], key: DiscSetKey) =>
    !sets.length || sets.includes(key)
  return {
    required: finished(four) + finished(two),
    counts: (key: DiscSetKey) =>
      (four > 0 && fits(setFilter4, key)) || (two > 0 && fits(setFilter2, key)),
    /** The required pieces that these discs have, and one more per finished set. */
    progress(discs: readonly ICachedDisc[]) {
      const counts = new Map<DiscSetKey, number>()
      for (const { setKey } of discs)
        counts.set(setKey, (counts.get(setKey) ?? 0) + 1)
      // Without a set, the other requirement counts by itself.
      const sets = [undefined, ...counts.keys()]
      const pieces = (
        most: number,
        filter: readonly DiscSetKey[],
        key?: DiscSetKey
      ) => {
        const n = key && fits(filter, key) ? counts.get(key)! : 0
        return n >= most ? finished(most) : n
      }
      let best = 0
      for (const a of sets)
        for (const b of sets)
          if (allowRainbow || a !== b)
            best = Math.max(
              best,
              pieces(four, setFilter4, a) + pieces(two, setFilter2, b)
            )
      return best
    },
  }
}

/** The filter that the build misses after this Swap. */
function fixedRestriction(
  { characterKey, equipped }: UpgradeSetup,
  filters: DiscGoal['filters'],
  candidate: ICachedDisc
): { missed?: 'sets' | 'main'; unfinished?: boolean } {
  const sets = setRequirements(filters)
  const worn = allDiscSlotKeys.map((slot) => equipped[slot]).filter(notEmpty)
  const build = [
    ...worn.filter(({ slotKey }) => slotKey !== candidate.slotKey),
    candidate,
  ]
  const allowed = (disc: ICachedDisc) =>
    mayUseDisc(characterKey, [], filters, disc)
  const after = sets.progress(build)
  const missed = !build.every(allowed)
    ? 'main'
    : after < sets.required
      ? 'sets'
      : undefined
  if (!missed) return {}
  // No single Swap can finish a build that is still being collected. The disc
  // must suit the filters itself and not undo any progress toward the sets.
  const before = sets.progress(worn)
  return {
    missed,
    unfinished:
      allowed(candidate) &&
      (after >= sets.required ||
        (before < sets.required &&
          after >= before &&
          sets.counts(candidate.setKey))),
  }
}

/** Hold all other slots fixed. A companion build can still compare with today's value. */
export function createGoalDiscScorer(
  setup: UpgradeSetup,
  goal: DiscGoal,
  baseline?: number
): (disc: ICachedDisc) => GoalUpgrade
export function createGoalDiscScorer(
  setup: UpgradeSetup,
  rules: { filters: DiscGoal['filters']; minimum?: number },
  baseline?: number
): (disc: ICachedDisc) => DiscUpgrade
export function createGoalDiscScorer(
  setup: UpgradeSetup,
  rules: { filters: DiscGoal['filters']; minimum?: number },
  baseline?: number
): (disc: ICachedDisc) => DiscUpgrade {
  return createScorer(setup, rules, { baseline })
}

function createScorer(
  setup: UpgradeSetup,
  { filters, minimum }: { filters: DiscGoal['filters']; minimum?: number },
  {
    checkLevel,
    allowUnfinished,
    baseline,
  }: {
    checkLevel?: boolean
    /** Compare with a build that misses its set or main stat filters already. */
    allowUnfinished?: boolean
    baseline?: number
  }
): (disc: ICachedDisc) => DiscUpgrade {
  const outside = (level: number) =>
    checkLevel && (level < filters.levelLow || level > filters.levelHigh)
  const limits = filters.statFilters.filter(({ disabled }) => !disabled)
  const slot = createSlotEvaluator(setup, limits)
  const engineBlocked =
    filters.optWengine &&
    !getEligibleEquipment(
      setup.characterKey,
      [],
      filters,
      [],
      setup.wengine ? [setup.wengine] : []
    ).wengines.length
  const threshold =
    minimum === undefined ? undefined : minimum - scoreTolerance(minimum)
  return (disc) => {
    const evaluator = slot(disc.slotKey)
    const { missed, unfinished } = fixedRestriction(setup, filters, disc)
    const tolerated = allowUnfinished && unfinished ? missed : undefined
    const restriction: DiscUpgrade['blocked'] = engineBlocked
      ? 'engine'
      : tolerated
        ? undefined
        : missed
    const current = baseline ?? evaluator.current
    const now = outside(disc.level) ? ('level' as const) : restriction
    const maximum = outside(discMaxLevel[disc.rarity])
      ? ('level' as const)
      : restriction
    const meetsLimits = (values: number[]) =>
      values.every((stat, i) => stat >= evaluator.minimum[i])
    const today = evaluator.score(disc)
    const equipped = setup.equipped[disc.slotKey]
    // Even when rainbow permits this Swap, identify an active set it loses.
    // Same set thresholds as the fixed-build requirements above.
    const key = equipped?.setKey
    const count =
      key && key !== disc.setKey
        ? Object.values(setup.equipped).filter((d) => d?.setKey === key).length
        : 0
    const swap = {
      value: today[0],
      // Column zero is the Target. The remaining columns are the enabled
      // limits in Search order, already signed for maximum constraints.
      missedLimits: limits.filter(
        (_, i) => !(today[i + 1] >= evaluator.minimum[i + 1])
      ),
      lostSet: key && (count === 2 || count === 4) ? { key, count } : undefined,
      blocked: now ?? (meetsLimits(today) ? undefined : ('limits' as const)),
      meetsGoal:
        threshold !== undefined
          ? !missed && !now && meetsLimits(today) && today[0] >= threshold
          : undefined,
    }
    let best = Number.NEGATIVE_INFINITY
    let worst = Number.POSITIVE_INFINITY
    let eligibleBest: number | undefined
    let chance = 0
    let goalChance = 0
    let average = 0
    let alwaysBetter = true
    let alwaysMeets = true
    const fourth = new FourthStatOdds()
    const fourthGoal =
      threshold !== undefined ? new FourthStatOdds() : undefined
    const kind = forEachRoll(
      disc,
      remainingRolls(disc),
      (finished, probability, givenFourth) => {
        const values = evaluator.score(finished)
        const value = values[0]
        best = Math.max(best, value)
        worst = Math.min(worst, value)
        const allowed = !maximum && meetsLimits(values)
        if (allowed)
          eligibleBest = Math.max(
            eligibleBest ?? Number.NEGATIVE_INFINITY,
            value
          )
        const improves = allowed && isBetter(value, current)
        // A goal is a finished build, so it always needs every filter.
        const meets =
          threshold !== undefined && !missed && allowed && value >= threshold
        if (givenFourth) {
          fourth.add(givenFourth, improves)
          fourthGoal?.add(givenFourth, meets)
        }
        if (probability === undefined) return
        average += value * probability
        if (improves) chance += probability
        else alwaysBetter = false
        if (meets) goalChance += probability
        else alwaysMeets = false
      }
    )
    const result = {
      disc,
      equipped,
      current,
      swap,
      eligibleBest,
      blocked:
        maximum ??
        (eligibleBest === undefined ? ('limits' as const) : undefined),
      unfinished: tolerated,
      meetsGoal:
        threshold !== undefined
          ? !missed && eligibleBest !== undefined && eligibleBest >= threshold
          : undefined,
    }
    if (kind === 'exact') return { ...result, kind, value: best }
    if (kind === 'unknown') {
      return {
        ...result,
        kind,
        worst,
        best,
        fourthChances:
          eligibleBest !== undefined ? fourth.results() : undefined,
        fourthGoalChances:
          eligibleBest !== undefined ? fourthGoal?.results() : undefined,
      }
    }
    return {
      ...result,
      kind,
      worst,
      best,
      average,
      chance: alwaysBetter ? 1 : chance,
      ...(threshold !== undefined && {
        goalChance: alwaysMeets ? 1 : goalChance,
      }),
    }
  }
}

type ComparisonRules = {
  filters: DiscGoal['filters']
  minimum?: number
  keepsGear: readonly CharacterKey[]
}

export type DiscComparison =
  | { status: 'done'; upgrade: DiscUpgrade }
  | {
      status: 'working' | 'unavailable' | 'partial' | 'failed' | 'reserved'
      upgrade?: never
    }

/** Keep one compiled evaluator per slot as new copies arrive. As with Upgrade
 * candidates, levels don't filter out unfinished discs. */
export function createDiscComparison(
  setup: UpgradeSetup,
  rules: ComparisonRules
) {
  let score: ((disc: ICachedDisc) => DiscUpgrade) | undefined
  function compare(disc: ICachedDisc): DiscComparison & { disc: ICachedDisc } {
    if (!setup.target.length) return { disc, status: 'unavailable' }
    if (
      !mayUseGearOf(
        disc.location,
        setup.characterKey,
        rules.keepsGear,
        rules.filters.useEquipped
      )
    )
      return { disc, status: 'reserved' }
    // Tracked goals use Search eligibility at each measured level. Manual
    // watches and Plan's Upgrade candidates still include unfinished gear.
    score ??= createScorer(setup, rules, {
      checkLevel: rules.minimum !== undefined,
      allowUnfinished: true,
    })
    const upgrade = score(disc)
    if (
      ![
        upgrade.current,
        upgrade.swap.value,
        ...(upgrade.kind === 'exact' ? [] : [upgrade.best, upgrade.worst]),
      ].every(Number.isFinite)
    )
      return { disc, status: 'unavailable' }
    return { disc, status: 'done', upgrade }
  }
  return (discs: readonly ICachedDisc[], signal: AbortSignal) =>
    scoreInBatches(setup, discs, signal, () => compare)
}

/** One other eligible Upgrade candidate, preferring a direct alternative in
 * the same slot. Reuse reviewed results and stop at the first viable Swap. */
export async function findDiscAlternative(
  disc: ICachedDisc,
  inventory: readonly ICachedDisc[],
  { agent, filters, keepsGear }: ComparisonRules & { agent: CharacterKey },
  compare: ReturnType<typeof createDiscComparison>,
  results: ReadonlyMap<string, DiscComparison>,
  signal: AbortSignal
): Promise<DiscUpgrade | 'none' | 'partial'> {
  const candidates = getUpgradeDiscs(agent, keepsGear, filters, inventory)
  let incomplete = false
  function improvement(result: DiscComparison) {
    const upgrade = result.upgrade
    if (!upgrade) {
      if (result.status !== 'reserved') incomplete = true
      return
    }
    if (
      upgrade.eligibleBest !== undefined &&
      isBetter(upgrade.eligibleBest, upgrade.current)
    )
      return upgrade
    return
  }
  for (const sameSlot of [true, false]) {
    const pending: ICachedDisc[] = []
    for (const other of candidates) {
      if (other.id === disc.id || (other.slotKey === disc.slotKey) !== sameSlot)
        continue
      const cached = results.get(other.id)
      if (!cached) pending.push(other)
      else {
        const upgrade = improvement(cached)
        if (upgrade) return upgrade
      }
    }
    for await (const batch of compare(pending, signal)) {
      for (const result of batch) {
        const upgrade = improvement(result)
        if (upgrade) return upgrade
      }
    }
    signal.throwIfAborted()
  }
  return incomplete ? 'partial' : 'none'
}
