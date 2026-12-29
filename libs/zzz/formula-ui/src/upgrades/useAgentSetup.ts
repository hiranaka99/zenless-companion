import { useDataManagerValues } from '@zenless-companion/common/database-ui'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { Team } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { useMemo } from 'react'
import { type AgentSetup, readAgentSetup } from '../agentCalculator'
import { useUnchanged } from './useUnchanged'

/**
 * An Agent's equipped build, squad and target, to try out changes on. It stays
 * the same object until something in it changes that counts. Render inside
 * `ValidatedTeams`.
 * @returns undefined if the Agent isn't in the roster
 */
export function useAgentSetup(
  key: CharacterKey,
  team?: Team
): AgentSetup | undefined {
  const { database } = useDatabaseContext()
  const chars = useDataManagerValues(database.chars)
  const discs = useDataManagerValues(database.discs)
  const wengines = useDataManagerValues(database.wengines)
  const teams = useDataManagerValues(database.teams)
  // The values after `key` are what this reads from the database.
  const next = useMemo(() => {
    const setup = readAgentSetup(database, key, team)
    return setup ? [{ key, setup }] : []
  }, [database, key, team, chars, discs, wengines, teams])
  return useUnchanged(next)[0]?.setup
}
