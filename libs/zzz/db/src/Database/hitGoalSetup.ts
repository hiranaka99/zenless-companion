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
  owner: CharacterKey = agent,
  recommended?: FormulaRef
): Omit<OptimizationGoal, 'minimum'> {
  const own = database.teams.get(agent) ?? defaultTeam(agent)
  const team = database.teams.get(owner) ?? defaultTeam(owner)
  const {
    teammates,
    bangboo,
    enemyPreset,
    enemyDef,
    enemyStunMultiplier,
    frames,
  } = team
  const { hits, settings } = getTeamTarget(team)
  const rules = database.optConfigs.get(own.teammates[0].optConfigId)
  const { generatedBuildListId, ...filters } = rules
    ? database.optConfigs.deCache(rules)
    : defaultOptConfig(agent)
  return {
    agent,
    filters,
    team: {
      teammates: teammates.map(({ characterKey }) => ({ characterKey })),
      bangboo,
      enemyPreset,
      enemyDef,
      enemyStunMultiplier,
      frames:
        recommended && frames.length <= 1 && !hits.length
          ? [
              {
                ...settings,
                multiplier: 1,
                ref: recommended,
              },
            ]
          : frames,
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
