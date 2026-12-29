import type { OptimizationGoal } from '@zenless-companion/zzz/db'
import { createGoalAnalysis, useGoalAnalysis } from './goalAnalysis'
import { findReplacement } from './replacement'
import { projectedDiscs } from './useDiscBuilds'
import { ownedBuilds } from './useOwnedBuilds'

const replacements = createGoalAnalysis(
  (db, goal, signal) =>
    findReplacement(
      db,
      goal,
      signal,
      ownedBuilds(db, goal.agent).snapshot().result,
      projectedDiscs(db, goal.agent).snapshot().result?.plannedOwned
    ),
  {
    includePlan: true,
    isPartial: (result) => result.reason === 'partial',
  }
)

export function useReplacement(goal: OptimizationGoal, enabled = true) {
  return useGoalAnalysis(replacements, goal, enabled)
}
