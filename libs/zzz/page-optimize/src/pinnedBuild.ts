import { discMaxLevel } from '@zenless-companion/zzz/consts'
import type { ICachedDisc, ZzzDatabase } from '@zenless-companion/zzz/db'
import {
  createGoalDiscScorer,
  type DiscUpgrade,
  getEligibleEquipment,
  type SolvedBuild,
} from '@zenless-companion/zzz/solver'
import { companionSetup, finishedVariants } from './discBuilds'
import { type GoalSearch, withGoalSolver } from './ownedBuilds'

export type PinnedResult =
  | {
      status: 'done'
      build: SolvedBuild
      eligibleNow?: number
      projection?: DiscUpgrade
    }
  | {
      status:
        | 'removed'
        | 'changed'
        | 'protected'
        | 'squad'
        | 'level'
        | 'equipped'
        | 'main'
        | 'empty'
        | 'partial'
    }

/** What a build search for one disc shows, also while it waits or has no result. */
export type PinnedState =
  | PinnedResult
  | {
      status:
        | 'queued'
        | 'paused'
        | 'running'
        | 'failed'
        | 'unavailable'
        | 'canceled'
    }

/** A trial replaces an entire slot, so check the copy against the original
 * eligible pool first. Never pin an ineligible disc or one of its twins. */
export async function findPinnedBuild(
  db: ZzzDatabase,
  prepared: GoalSearch,
  disc: ICachedDisc,
  signal: AbortSignal,
  atMaximum?: { minimum?: number }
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
  const level = atMaximum ? discMaxLevel[disc.rarity] : disc.level
  const eligible = atMaximum
    ? getEligibleEquipment(
        args.characterKey,
        keepsGear,
        prepared.filters,
        [{ ...disc, level }],
        []
      ).discsBySlot[slot].length > 0
    : args.discsBySlot[slot].includes(disc)
  if (!eligible) {
    if (
      location &&
      location !== args.characterKey &&
      keepsGear.includes(location)
    )
      return {
        status: setup.squad.members.includes(location) ? 'squad' : 'protected',
      }
    const { levelLow, levelHigh, useEquipped } = prepared.filters
    if (location && location !== args.characterKey && !useEquipped)
      return { status: 'equipped' }
    if (level < levelLow || level > levelHigh) return { status: 'level' }
    return { status: 'main' }
  }
  const result = await withGoalSolver(prepared, signal, (search) =>
    search({ slot, discs: atMaximum ? finishedVariants(disc) : [disc] })
  )
  signal.throwIfAborted()
  const after = stale()
  if (after) return { status: after }
  const best = result.builds[0]
  if (!best) return { status: result.partial ? 'partial' : 'empty' }
  if (!atMaximum)
    return { status: 'done', build: best, eligibleNow: best.value }
  const build = { ...best, discIds: { ...best.discIds, [slot]: disc.id } }
  const worn = db.chars.get(args.characterKey)?.equippedDiscs[slot]
  const score = createGoalDiscScorer(
    companionSetup(
      prepared,
      build,
      disc,
      worn ? db.discs.get(worn) : undefined
    ),
    { filters: prepared.filters, minimum: atMaximum.minimum },
    prepared.value
  )
  const projection = score(disc)
  const now = args.discsBySlot[slot].includes(disc) && !projection.swap.blocked
  return {
    status: 'done',
    build,
    projection,
    ...(now && { eligibleNow: projection.swap.value }),
  }
}
