import { useDataManagerValues } from '@zenless-companion/common/database-ui'
import type { OptimizationGoal } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import {
  findOwnedBuilds,
  type OwnedBuilds,
} from '@zenless-companion/zzz/page-optimize/goal-search'
import { useLayoutEffect, useMemo, useState } from 'react'

type SearchState = {
  status: 'running' | 'interrupted' | 'failed' | 'unavailable' | 'done'
  result?: OwnedBuilds
  controller?: AbortController
  isCurrent: () => boolean
}

// Carry the comparison across the Account → Plan link without saving any
// analysis in the database or replacing the player's Optimize results.
const completed = new WeakMap<OptimizationGoal, SearchState>()

export function useOwnedBuilds(goal: OptimizationGoal) {
  const { database } = useDatabaseContext()
  const discs = useDataManagerValues(database.discs)
  const wengines = useDataManagerValues(database.wengines)
  const characters = useDataManagerValues(database.chars)
  const meta = useDataManagerValues(database.charMeta)
  const isCurrent = useMemo(
    () => () =>
      database.discs.values === discs &&
      database.wengines.values === wengines &&
      database.chars.values === characters &&
      database.charMeta.values === meta &&
      database.optimizationGoals.get().goals.includes(goal),
    [database, discs, wengines, characters, meta, goal]
  )
  const [work, setWork] = useState<SearchState>()
  const latest = work?.isCurrent === isCurrent ? work : completed.get(goal)
  const state = latest?.isCurrent() ? latest : undefined
  const controller = state?.controller
  useLayoutEffect(() => () => controller?.abort(), [controller])

  async function search() {
    const controller = new AbortController()
    completed.delete(goal)
    setWork({ status: 'running', controller, isCurrent })
    try {
      const result = await findOwnedBuilds(database, goal, controller.signal)
      if (controller.signal.aborted || !isCurrent()) return
      const next: SearchState = {
        status: result ? 'done' : 'unavailable',
        result,
        isCurrent,
      }
      completed.set(goal, next)
      setWork(next)
    } catch {
      if (!controller.signal.aborted && isCurrent())
        setWork({ status: 'failed', isCurrent })
    }
  }
  function cancel() {
    controller?.abort()
    setWork({ status: 'interrupted', isCurrent })
  }
  return { state, search, cancel, isCurrent }
}
