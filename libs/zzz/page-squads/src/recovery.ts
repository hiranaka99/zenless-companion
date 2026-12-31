import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type {
  ICachedNamedSquad,
  NamedSquad,
  ZzzDatabase,
} from '@zenless-companion/zzz/db'

import { demoMode } from '@zenless-companion/zzz/util'

export type Draft = Pick<NamedSquad, 'name' | 'agents' | 'bangboo'>
type Recovery =
  | { draft: Draft; original?: ICachedNamedSquad }
  | { optimize: string; agent: CharacterKey }

// Keep a failed edit in this tab only, outside inventory and account exports.
function key(database: ZzzDatabase) {
  return `companion.squadRecovery.${database.dbIndex}`
}
export function keepRecovery(database: ZzzDatabase, recovery?: Recovery) {
  if (demoMode) return false
  try {
    if (recovery)
      sessionStorage.setItem(key(database), JSON.stringify(recovery))
    else sessionStorage.removeItem(key(database))
    return true
  } catch {
    return false
  }
}

export function readRecovery(database: ZzzDatabase): Recovery | undefined {
  if (demoMode) return
  try {
    const raw = sessionStorage.getItem(key(database))
    if (!raw) return
    const saved = JSON.parse(raw)
    const { namedSquads } = database
    if (typeof saved.optimize === 'string') {
      const squad = namedSquads.get(saved.optimize)
      if (squad?.agents.includes(saved.agent))
        return { optimize: squad.id, agent: saved.agent }
      return
    }
    const draft = namedSquads.validate(saved.draft)
    if (!draft || (!draft.name && !draft.agents.length && !draft.bangboo))
      return
    const original =
      typeof saved.original?.id === 'string'
        ? namedSquads.get(saved.original.id)
        : undefined
    // A changed or deleted original must never be overwritten by recovery.
    return {
      draft,
      original:
        original && JSON.stringify(original) === JSON.stringify(saved.original)
          ? original
          : undefined,
    }
  } catch {
    return
  }
}
