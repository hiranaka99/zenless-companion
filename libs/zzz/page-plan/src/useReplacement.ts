import type { OptimizationGoal } from '@zenless-companion/zzz/db'
import { createGoalAnalysis, useGoalAnalysis } from './goalAnalysis'
import { findReplacement } from './replacement'

const replacements = createGoalAnalysis(findReplacement, {
  includePlan: true,
  isPartial: (result) => result.reason === 'partial',
})

export function useReplacement(goal: OptimizationGoal, enabled = true) {
  return useGoalAnalysis(replacements, goal, enabled)
}
