import type { OptimizationGoal } from '@zenless-companion/zzz/db'
import {
  findDiscBuilds,
  prepareGoalSearch,
} from '@zenless-companion/zzz/page-optimize/goal-search'
import { createGoalAnalysis, useGoalAnalysis } from './goalAnalysis'
import { projection } from './replacement'

const discs = createGoalAnalysis(findDiscBuilds, {
  isPartial: (result) => result.partial,
})

export const projectedDiscs = createGoalAnalysis(
  async (db, goal, signal) => {
    const current = await prepareGoalSearch(db, goal, signal)
    if (!current) return
    const plan = projection(db, goal, current)
    if (!plan?.inputs) return
    const engine = plan.projectedWengine
    const prepared = await prepareGoalSearch(
      db,
      goal,
      signal,
      { ...current.setup, ...plan.inputs },
      engine ? [engine] : db.wengines.values
    )
    if (!prepared) return
    prepared.args.numOfBuilds = 1
    return findDiscBuilds(db, goal, signal, { prepared, engine })
  },
  { includePlan: true, isPartial: (result) => result.partial }
)

export function useDiscBuilds(
  goal: OptimizationGoal,
  enabled = true,
  projected = false
) {
  return useGoalAnalysis(projected ? projectedDiscs : discs, goal, enabled)
}
