import type { OptimizationGoal } from '@zenless-companion/zzz/db'
import { findDiscBuilds } from '@zenless-companion/zzz/page-optimize/goal-search'
import { createGoalAnalysis, useGoalAnalysis } from './goalAnalysis'

const discs = createGoalAnalysis(findDiscBuilds, {
  isPartial: (result) => result.partial,
})

export function useDiscBuilds(goal: OptimizationGoal, enabled = true) {
  return useGoalAnalysis(discs, goal, enabled)
}
