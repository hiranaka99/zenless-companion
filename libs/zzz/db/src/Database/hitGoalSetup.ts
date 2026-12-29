import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { ZzzDatabase } from './Database'
import type { OptimizationGoal } from './DataEntries'
import {
  defaultTeam,
  type FormulaRef,
  getTeamTarget,
} from './DataManagers/TeamDataManager'
import { defaultOptConfig } from './defaultOptConfig'

/** Snapshot the own setup without creating a squad, filters, or result links. */
export function hitGoalSetup(
  database: ZzzDatabase,
  agent: CharacterKey,
  ref?: FormulaRef
): Omit<OptimizationGoal, 'minimum'> {
  const team = database.teams.get(agent) ?? defaultTeam(agent)
  const { teammates, bangboo, enemyPreset, enemyDef, enemyStunMultiplier } =
    team
  const { generatedBuildListId, ...filters } =
    database.optConfigs.get(teammates[0].optConfigId) ?? defaultOptConfig(agent)
  return {
    agent,
    filters,
    team: {
      teammates: teammates.map(({ characterKey }) => ({ characterKey })),
      bangboo,
      enemyPreset,
      enemyDef,
      enemyStunMultiplier,
      frames: [{ ...getTeamTarget(team).settings, multiplier: 1, ref }],
    },
  }
}
