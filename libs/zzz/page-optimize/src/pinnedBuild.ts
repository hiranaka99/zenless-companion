import type { ICachedDisc, ZzzDatabase } from '@zenless-companion/zzz/db'
import type { SolvedBuild } from '@zenless-companion/zzz/solver'
import { type GoalSearch, withGoalSolver } from './ownedBuilds'

export type PinnedResult =
  | { status: 'done'; build: SolvedBuild }
  | {
      status:
        | 'removed'
        | 'changed'
        | 'protected'
        | 'squad'
        | 'filters'
        | 'empty'
        | 'partial'
    }

/** A trial replaces an entire slot, so check the copy against the original
 * eligible pool first. Never pin an ineligible disc or one of its twins. */
export async function findPinnedBuild(
  db: ZzzDatabase,
  prepared: GoalSearch,
  disc: ICachedDisc,
  signal: AbortSignal
): Promise<PinnedResult> {
  // Cached records are immutable. Recreating the ID with identical stats
  // still produces a new record, including between dispatch and completion.
  function stale() {
    const current = db.discs.get(disc.id)
    if (!current) return 'removed'
    if (current !== disc) return 'changed'
    return undefined
  }
  signal.throwIfAborted()
  const before = stale()
  if (before) return { status: before }
  const { args, setup, keepsGear } = prepared
  const { slotKey: slot, location } = disc
  if (!args.discsBySlot[slot].includes(disc)) {
    if (
      location &&
      location !== args.characterKey &&
      keepsGear.includes(location)
    )
      return {
        status: setup.squad.members.includes(location) ? 'squad' : 'protected',
      }
    return { status: 'filters' }
  }
  const result = await withGoalSolver(prepared, signal, (search) =>
    search({ slot, discs: [disc] })
  )
  signal.throwIfAborted()
  const after = stale()
  if (after) return { status: after }
  const build = result.builds[0]
  return build
    ? { status: 'done', build }
    : { status: result.partial ? 'partial' : 'empty' }
}
