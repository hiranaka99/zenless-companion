import {
  bangbooMaxLevels,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
import {
  type NamedSquad,
  teamCharacterKeys,
  type ZzzDatabase,
} from '@zenless-companion/zzz/db'
import { isTimedCondition } from '@zenless-companion/zzz/formula'
import {
  type CalculatorInputs,
  readAgentSetup,
} from '@zenless-companion/zzz/formula-ui/calculator'

export type SquadSetup = {
  inputs: CalculatorInputs
  /** Whose Optimize sets the enemy and everything that nothing times */
  settingsOf: CharacterKey
}

/**
 * What the database has for a saved squad: the equipped builds, and the settings
 * of the member whose squad in Optimize is this one, or else of the first member.
 * @returns the Agents that aren't in the roster if there are any
 * @throws if saved squads haven't been checked yet, like `readAgentSetup`
 */
export function readSquadSetup(
  database: ZzzDatabase,
  { agents, bangboo }: Pick<NamedSquad, 'agents' | 'bangboo'>
): SquadSetup | { missing: CharacterKey[] } {
  const missing = agents.filter((key) => !database.chars.get(key))
  if (missing.length || !agents.length) return { missing }

  const isThisSquad = (key: CharacterKey) => {
    const team = database.teams.get(key)
    const members = team ? teamCharacterKeys(team) : []
    return (
      members.length === agents.length &&
      members.every((member) => agents.includes(member))
    )
  }
  const settingsOf = agents.find(isThisSquad) ?? agents[0]
  const place = agents.indexOf(settingsOf)
  // Everyone keeps the same next Agent.
  const members = [...agents.slice(place), ...agents.slice(0, place)]
  const { agent, squad } = readAgentSetup(database, settingsOf)!
  const includes = (key: CharacterKey) => members.includes(key)
  const { bothStates: _, ...shared } = squad
  return {
    settingsOf,
    inputs: {
      agent,
      teammates: members
        .slice(1)
        .map((key) => readAgentSetup(database, key)!.agent),
      squad: {
        ...shared,
        members,
        settings: {
          ...squad.settings,
          // One hit can be a crit or not. A whole fight has both.
          critMode: 'avg',
          conditionals: squad.settings.conditionals.filter(
            ({ sheet, src, dst, condKey }) =>
              includes(src) &&
              (!dst || includes(dst)) &&
              !isTimedCondition(src, sheet, condKey)
          ),
        },
        // The squad decides on the Bangboo, and Optimize on its settings.
        bangboo: bangboo && {
          ...(squad.bangboo?.key === bangboo
            ? squad.bangboo
            : { key: bangboo, ...bangbooMaxLevels, conditionals: [] }),
        },
      },
    },
  }
}
