import {
  allCharacterKeys,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
import {
  isDamageRef,
  parseFormulaRef,
} from '@zenless-companion/zzz/formula/persistence'
import { z } from 'zod'
import type { ZzzDatabase } from '../Database'
import { DataEntry } from '../DataEntry'
import type { OptConfig } from '../DataManagers/OptConfigDataManager'
import type { Team } from '../DataManagers/TeamDataManager'

/** Only the comparison is saved. Equipment and levels come from the roster. */
export type OptimizationGoal = {
  agent: CharacterKey
  minimum: number
  team: Team
  filters: Omit<OptConfig, 'generatedBuildListId'>
}

type OptimizationGoals = { goals: OptimizationGoal[] }
const goalRow = z.object({
  agent: z.enum(allCharacterKeys),
  minimum: z.number().positive(),
  team: z.looseObject({
    teammates: z.array(z.unknown()),
    frames: z.tuple([z.looseObject({ ref: z.unknown() })]),
  }),
  filters: z.unknown(),
})

export class OptimizationGoalsEntry extends DataEntry<
  'optimizationGoals',
  OptimizationGoals
> {
  constructor(database: ZzzDatabase, initial?: OptimizationGoals) {
    super(database, 'optimizationGoals', () => ({ goals: [] }), initial)
  }
  private read(raw: unknown): OptimizationGoal | undefined {
    const row = goalRow.safeParse(raw).data
    if (!row) return
    const { agent, minimum } = row
    const team = this.database.teams.validate(row.team, agent)
    const rules = this.database.optConfigs.validate(row.filters)
    if (
      !team ||
      !rules ||
      team.teammates.length !== row.team.teammates.length ||
      team.frames.length !== 1
    )
      return
    // A hit absent from today's catalog must never become Recommended.
    const ref = parseFormulaRef(row.team.frames[0].ref)
    if (!ref || !isDamageRef(ref)) return
    team.frames[0].ref = ref
    const { generatedBuildListId, ...filters } = rules
    return { agent, minimum, team, filters }
  }
  override validate(raw: unknown) {
    const rows = z.object({ goals: z.array(z.unknown()) }).safeParse(raw).data
    if (!rows) return
    const goals = new Map<CharacterKey, OptimizationGoal>()
    for (const rawGoal of rows.goals) {
      const goal = this.read(rawGoal)
      if (goal && !goals.has(goal.agent)) goals.set(goal.agent, goal)
    }
    return { goals: [...goals.values()] }
  }
  put(value: OptimizationGoal) {
    const goal = this.read(value)
    if (!goal) return false
    const goals = [...this.data.goals]
    const index = goals.findIndex(({ agent }) => agent === goal.agent)
    goals[index < 0 ? goals.length : index] = goal
    return this.replace({ goals })
  }
  stop(agent: CharacterKey) {
    return this.replace({
      goals: this.data.goals.filter((goal) => goal.agent !== agent),
    })
  }
  override exportZOOD() {}
  override importZOOD() {}
}
