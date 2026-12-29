import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { ZzzDatabase } from './Database'
import type { OptimizationGoal } from './DataEntries'
import {
  defaultTeam,
  type FormulaRef,
  getTeamTarget,
} from './DataManagers/TeamDataManager'
import { defaultOptConfig } from './defaultOptConfig'

/** Keep the Agent's Search rules even when a teammate supplies the fight. */
export function goalSetup(
  database: ZzzDatabase,
  agent: CharacterKey,
  owner: CharacterKey = agent
): Omit<OptimizationGoal, 'minimum'> {
  const own = database.teams.get(agent) ?? defaultTeam(agent)
  const {
    teammates,
    bangboo,
    enemyPreset,
    enemyDef,
    enemyStunMultiplier,
    frames,
  } = database.teams.get(owner) ?? defaultTeam(owner)
  const { generatedBuildListId, ...filters } =
    database.optConfigs.get(own.teammates[0].optConfigId) ??
    defaultOptConfig(agent)
  return {
    agent,
    filters,
    team: {
      teammates: teammates.map(({ characterKey }) => ({ characterKey })),
      bangboo,
      enemyPreset,
      enemyDef,
      enemyStunMultiplier,
      frames,
    },
  }
}

/** Start a fresh target without changing the saved fight in Optimize. */
export function hitGoalSetup(
  database: ZzzDatabase,
  agent: CharacterKey,
  ref?: FormulaRef
): Omit<OptimizationGoal, 'minimum'> {
  const setup = goalSetup(database, agent)
  return {
    ...setup,
    team: {
      ...setup.team,
      frames: [{ ...getTeamTarget(setup.team).settings, multiplier: 1, ref }],
    },
  }
}
