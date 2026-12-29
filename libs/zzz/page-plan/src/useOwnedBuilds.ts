import type { OptimizationGoal } from '@zenless-companion/zzz/db'
import { findOwnedBuilds } from '@zenless-companion/zzz/page-optimize/goal-search'
import { createGoalAnalysis, useGoalAnalysis } from './goalAnalysis'

export const ownedBuilds = createGoalAnalysis(findOwnedBuilds, {
  isPartial: (result) => !!result.partial,
})

export function useOwnedBuilds(goal: OptimizationGoal, enabled = true) {
  return useGoalAnalysis(ownedBuilds, goal, enabled)
}
