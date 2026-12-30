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
}

export type GoalUpgrade = DiscUpgrade & {
  meetsGoal: boolean
  swap: { meetsGoal: boolean }
} & ({ kind: 'rolled'; goalChance: number } | { kind: 'unknown' | 'exact' })

// Unlike a full Search the fixed build can have empty slots. With rainbow
// enabled only explicit set requirements apply, and a four can meet both.
function fixedRestriction(
  { characterKey, equipped }: UpgradeSetup,
  filters: DiscGoal['filters'],
  candidate: ICachedDisc
): GoalUpgrade['blocked'] {
  const { allowRainbow, setFilter2, setFilter4 } = filters
  const counts = new Map<DiscSetKey, number>()
  for (const slot of allDiscSlotKeys) {
    const disc = slot === candidate.slotKey ? candidate : equipped[slot]
    if (!disc) continue
    if (!mayUseDisc(characterKey, [], filters, disc)) return 'main'
    counts.set(disc.setKey, (counts.get(disc.setKey) ?? 0) + 1)
  }
  const four = [...counts].find(
    ([key, n]) => n >= 4 && (!setFilter4.length || setFilter4.includes(key))
  )?.[0]
  if ((!allowRainbow || setFilter4.length) && !four) return 'sets'
  if (
    (!allowRainbow || setFilter2.length) &&
    ![...counts].some(
      ([key, n]) =>
        n >= 2 &&
        (allowRainbow || key !== four) &&
        (!setFilter2.length || setFilter2.includes(key))
    )
  )
    return 'sets'
  return undefined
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
  return createScorer(setup, rules, false, baseline)
}

function createScorer(
  setup: UpgradeSetup,
  { filters, minimum }: { filters: DiscGoal['filters']; minimum?: number },
  checkLevel: boolean,
  baseline?: number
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
    const restriction = engineBlocked
      ? 'engine'
      : fixedRestriction(setup, filters, disc)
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
          ? !now && meetsLimits(today) && today[0] >= threshold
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
        const meets = threshold !== undefined && allowed && value >= threshold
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
      meetsGoal:
        threshold !== undefined
          ? eligibleBest !== undefined && eligibleBest >= threshold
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
    score ??= createScorer(setup, rules, rules.minimum !== undefined)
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
