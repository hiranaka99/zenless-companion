import { useDataManagerBase } from '@zenless-companion/common/database-ui'
import { useStableValue } from '@zenless-companion/common/react-util'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  defaultTeam,
  type TargetSettings,
  type Team,
} from '@zenless-companion/zzz/db'
import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { useDatabaseContext } from '../context'

export function useTeam(
  characterKey: CharacterKey | '' | undefined
): Team | undefined {
  const { database } = useDatabaseContext()
  return useDataManagerBase(database.teams, characterKey)
}

/** Skip subscriber renders for unrelated edits, even when validation
 * recreates the selected arrays. Cache per subscription and snapshot. */
export function useTeamSlice<Value>(
  key: CharacterKey,
  select: (team: Team) => Value
) {
  const {
    database: { teams },
  } = useDatabaseContext()
  const snapshot = useMemo(() => {
    let previous:
      | { team: Team; signature: string | undefined; value: Value }
      | undefined
    return () => {
      const team = teams.get(key) ?? defaultTeam(key)
      if (previous?.team === team) return previous.value
      const next = select(team)
      const signature = JSON.stringify(next)
      const value =
        previous && previous.signature === signature ? previous.value : next
      previous = { team, signature, value }
      return value
    }
  }, [teams, key, select])
  return useSyncExternalStore(
    useCallback((notify) => teams.follow(key, notify), [teams, key]),
    snapshot
  )
}

/** A setting that every hit of the squad's target shares. */
export function useTargetSetting<Field extends keyof TargetSettings>(
  key: CharacterKey,
  field: Field
): TargetSettings[Field] {
  const select = useCallback(
    (team: Team) => (team.frames[0] ?? defaultTeam(key).frames[0])[field],
    [key, field]
  )
  return useTeamSlice(key, select)
}

/** Validation recreates nested arrays on every team edit. Compare only the
 * selected persisted fields, keeping their references stable for providers. */
export function useStableTeamSlice<Value>(
  team: Team,
  select: (team: Team) => Value
) {
  return useStableValue(useMemo(() => select(team), [team, select]))
}
