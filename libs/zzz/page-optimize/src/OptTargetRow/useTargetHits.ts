import {
  type FormulaRef,
  getTeamTarget,
  missingTargetHits,
  type TargetHit,
  type Team,
} from '@zenless-companion/zzz/db'
import { useDatabaseContext, useTeamSlice } from '@zenless-companion/zzz/db-ui'
import {
  useEquippedHitValues,
  useResolvedOptTarget,
  useSetupOwner,
} from '@zenless-companion/zzz/formula-ui'
import { createContext, useContext } from 'react'

/** When editing a goal the whole list belongs to a local draft, including its name. */
export const TargetDraftContext = createContext<{
  team: Team
  onChange: (team: Team) => void
} | null>(null)

/**
 * How many of several saved hits the page has to leave out: they no longer
 * exist, or have no equivalent in this squad.
 */
function useMissingHits() {
  const key = useSetupOwner()!
  const { list, recommended } = useResolvedOptTarget()
  const saved = useTeamSlice(key, savedCount)
  if (useContext(TargetDraftContext)) return 0
  if (saved.hits + saved.missing <= 1) return 0
  return saved.missing + saved.hits - (recommended ? 0 : list.length)
}
const savedCount = (team: Team) => ({
  hits: getTeamTarget(team).hits.length,
  missing: missingTargetHits(team),
})

type HitsEdit = (hits: readonly TargetHit[]) => readonly TargetHit[] | false

/** What the player calls the target. A single hit has no name. */
export function useTargetName() {
  const key = useSetupOwner()!
  const { several } = useResolvedOptTarget()
  const name = useTeamSlice(key, savedName)
  const draft = useContext(TargetDraftContext)
  return several ? (draft ? savedName(draft.team) : name) : undefined
}
const savedName = (team: Team) => getTeamTarget(team).name

/** Changes a hit of the target. No change if it returns nothing. */
export type ChangeHit = (
  change: (ref: FormulaRef) => FormulaRef | undefined
) => void

/**
 * Edits the hits of the target. The first edit of a recommended target also
 * chooses it, so that later corrections don't replace it.
 * @returns whether the hits were saved
 */
export function useEditHits() {
  const { database } = useDatabaseContext()
  const key = useSetupOwner()!
  const { list } = useResolvedOptTarget()
  const missing = useMissingHits()
  const draft = useContext(TargetDraftContext)
  if (draft)
    return (edit: HitsEdit) => {
      const hits = edit(list)
      const frames = hits && database.teams.framesOfHits(draft.team, hits)
      if (!frames) return false
      draft.onChange({ ...draft.team, frames })
      return true
    }
  return (edit: HitsEdit) =>
    database.teams.setTargetHits(key, (saved) =>
      edit(saved.length && !missing ? saved : list)
    )
}

/** Edits the hit in this place of the target's list, such as its count. */
export function useEditHit(index: number) {
  const editHits = useEditHits()
  return (edit: (hit: TargetHit) => Partial<TargetHit> | undefined) =>
    editHits((hits) => {
      const change = hits[index] && edit(hits[index])
      if (!change) return false
      return hits.map((hit, i) => (i === index ? { ...hit, ...change } : hit))
    })
}

/** Changes what the hit in this place of the target's list is. */
export function useChangeHit(index: number): ChangeHit {
  const editHit = useEditHit(index)
  return (change) => {
    editHit((hit) => {
      const ref = change(hit.ref)
      return ref && { ref }
    })
  }
}

/**
 * Which of several hits add nothing to the total, and why. `issues` has those of
 * the page's list, `missing` the number of saved hits that the list is without
 * and `count` the number of both. A single hit has no issues.
 */
export function useHitIssues() {
  const { hits, several } = useResolvedOptTarget()
  const values = useEquippedHitValues()
  const missing = useMissingHits()
  const issues = hits.map((_, i) => {
    if (!several) return undefined
    if (values[i] === undefined) return 'unavailable' as const
    if (values[i] === 0) return 'zero' as const
    return undefined
  })
  return { issues, missing, count: issues.filter(Boolean).length + missing }
}
