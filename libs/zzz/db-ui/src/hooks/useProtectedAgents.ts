import { useDataManagerBase } from '@zenless-companion/common/database-ui'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { useDatabaseContext } from '../context'

/** Whether the player keeps this Agent's gear out of other Agents' searches. */
export function useKeepGear(characterKey: CharacterKey) {
  const { database } = useDatabaseContext()
  return !!useDataManagerBase(database.charMeta, characterKey)?.keepGear
}

/**
 * The Agents in the roster whose gear the player keeps. It stays the same array
 * until they change, whatever else is edited.
 */
export function useProtectedAgents(): readonly CharacterKey[] {
  const {
    database: { chars, charMeta },
  } = useDatabaseContext()
  const snapshot = useMemo(() => {
    let roster: typeof chars.keys | undefined
    let meta: typeof charMeta.entries | undefined
    let joined = ''
    return () => {
      if (roster !== chars.keys || meta !== charMeta.entries) {
        roster = chars.keys
        meta = charMeta.entries
        joined = roster.filter((key) => charMeta.get(key).keepGear).join()
      }
      return joined
    }
  }, [chars, charMeta])
  const joined = useSyncExternalStore(
    useCallback(
      (notify) => {
        const unfollows = [
          chars.followStore(notify),
          charMeta.followStore(notify),
        ]
        return () => unfollows.forEach((unfollow) => unfollow())
      },
      [chars, charMeta]
    ),
    snapshot
  )
  return useMemo(
    () => (joined ? (joined.split(',') as CharacterKey[]) : []),
    [joined]
  )
}
