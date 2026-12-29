import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { SavedBuild } from '@zenless-companion/zzz/db'
import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { useDatabaseContext } from '../context'

/** The Agent's saved builds, newest first. Search results and other Agents'
 * builds share the store, but replacing them doesn't change this snapshot. */
export function useSavedBuilds(agent: CharacterKey): SavedBuild[] {
  const { generatedBuildList: lists } = useDatabaseContext().database
  const snapshot = useMemo(() => {
    let entries: typeof lists.entries | undefined
    let selected: typeof lists.entries = []
    let builds: SavedBuild[] = []
    return () => {
      if (entries === lists.entries) return builds
      entries = lists.entries
      const next = entries.filter(([, list]) => list.agent === agent)
      if (
        next.length !== selected.length ||
        next.some(
          ([id, list], i) => selected[i][0] !== id || selected[i][1] !== list
        )
      ) {
        selected = next
        builds = lists.savedBuilds(agent)
      }
      return builds
    }
  }, [lists, agent])
  return useSyncExternalStore(
    useCallback((notify) => lists.followStore(notify), [lists]),
    snapshot
  )
}
