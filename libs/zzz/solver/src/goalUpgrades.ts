import { allDiscSlotKeys, type DiscSetKey } from '@zenless-companion/zzz/consts'
import type { ICachedDisc, OptimizationGoal } from '@zenless-companion/zzz/db'
import { forEachRoll, isBetter, remainingRolls } from './discRolls'
import { getEligibleEquipment, mayUseDisc } from './eligibility'
import { scoreTolerance } from './tolerance'
import {
  createSlotEvaluator,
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

export type GoalUpgrade = Upgrade & {
  /** Bounds and averages cover all rolls. Both chances count eligible builds only. */
  eligibleBest?: number
  meetsGoal: boolean
  blocked?: 'sets' | 'main' | 'limits' | 'engine'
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
  { filters, minimum }: DiscGoal,
  baseline?: number
): (disc: ICachedDisc) => GoalUpgrade {
  const slot = createSlotEvaluator(setup, filters.statFilters)
  const engineBlocked =
    filters.optWengine &&
    !getEligibleEquipment(
      setup.characterKey,
      [],
      filters,
      [],
      setup.wengine ? [setup.wengine] : []
    ).wengines.length
  const threshold = minimum - scoreTolerance(minimum)
  return (disc) => {
    const evaluator = slot(disc.slotKey)
    const restriction = engineBlocked
      ? 'engine'
      : fixedRestriction(setup, filters, disc)
    const current = baseline ?? evaluator.current
    let best = Number.NEGATIVE_INFINITY
    let worst = Number.POSITIVE_INFINITY
    let eligibleBest: number | undefined
    let chance = 0
    let goalChance = 0
    let average = 0
    let alwaysBetter = true
    let alwaysMeets = true
    const kind = forEachRoll(
      disc,
      remainingRolls(disc),
      (finished, probability) => {
        const values = evaluator.score(finished)
        const value = values[0]
        best = Math.max(best, value)
        worst = Math.min(worst, value)
        const eligible =
          !restriction &&
          values.every((stat, i) => stat >= evaluator.minimum[i])
        if (eligible)
          eligibleBest = Math.max(
            eligibleBest ?? Number.NEGATIVE_INFINITY,
            value
          )
        if (probability === undefined) return
        average += value * probability
        if (eligible && isBetter(value, current)) chance += probability
        else alwaysBetter = false
        if (eligible && value >= threshold) goalChance += probability
        else alwaysMeets = false
      }
    )
    const result = {
      disc,
      equipped: setup.equipped[disc.slotKey],
      current,
      eligibleBest,
      blocked:
        restriction ??
        (eligibleBest === undefined ? ('limits' as const) : undefined),
      meetsGoal: eligibleBest !== undefined && eligibleBest >= threshold,
    }
    if (kind === 'exact') return { ...result, kind, value: best }
    if (kind === 'unknown') return { ...result, kind, worst, best }
    return {
      ...result,
      kind,
      worst,
      best,
      average,
      chance: alwaysBetter ? 1 : chance,
      goalChance: alwaysMeets ? 1 : goalChance,
    }
  }
}
