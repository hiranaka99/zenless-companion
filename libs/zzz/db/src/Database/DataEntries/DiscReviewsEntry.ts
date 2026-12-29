import { allDiscSubStatKeys } from '@zenless-companion/zzz/consts'
import { substatSchema } from '@zenless-companion/zzz/schema'
import { z } from 'zod'
import type { ICachedDisc, IZZZDatabase } from '../../Interfaces'
import type { ZzzDatabase } from '../Database'
import { DataEntry } from '../DataEntry'
import {
  sameGroup,
  discProgression as signature,
} from '../DataManagers/discMatching'
import type { ImportResult } from '../exim'

export const reviewDecisions = ['keep', 'level', 'later', 'reviewed'] as const
const reviewed = z.object({
  level: z.number().int().nonnegative(),
  substats: z.array(substatSchema),
})
function isEnhancement(before: z.infer<typeof reviewed>, disc: ICachedDisc) {
  return (
    disc.level > before.level &&
    before.substats.every((s) =>
      disc.substats.some(
        (next) => next.key === s.key && next.upgrades >= s.upgrades
      )
    )
  )
}

const choice = z.object({
  decision: z.enum(reviewDecisions).optional(),
  lastReviewed: reviewed.optional(),
})
// Even an identical drop can reuse a deleted ID within the same clock tick.
// Preview and commit can reproduce the same sequence with a shared clock.
function nextCopyId(lastCopy = 0) {
  return Math.max(Date.now(), lastCopy + 1)
}

const copyId = z.number().int().nonnegative().optional()
const reviewSchema = z.object({
  id: z.string(),
  copyId,
  signature: z.string(),
  source: z.enum(['selected', 'new', 'upgraded', 'ambiguous']),
  ...choice.shape,
  previous: choice.optional(),
  // One observation per copy, independent of the last local decision.
  preceding: reviewed.optional().catch(undefined),
  // Only the keys seen at level zero survive beyond the preceding observation.
  startingKeys: z.array(z.enum(allDiscSubStatKeys)).optional().catch(undefined),
})
const section = z.object({ rows: z.array(reviewSchema), lastCopy: copyId })
export type DiscReview = z.infer<typeof reviewSchema>
export type ReviewDecision = (typeof reviewDecisions)[number]
const flags = z.object({
  lock: z.boolean().optional(),
  trash: z.boolean().optional(),
})
// Only slot storage has a verified Live Import link. Never accept these
// marks from a file, or export them with the portable review decisions.
const historySchema = section.extend({
  started: z.boolean(),
  live: z.record(z.string(), flags).optional(),
})
type History = z.infer<typeof historySchema>

export class DiscReviewsEntry extends DataEntry<'discReviews', History> {
  constructor(db: ZzzDatabase, initial?: History) {
    super(
      db,
      'discReviews',
      (db) => ({ started: !!db.discs.size, rows: [] }),
      initial
    )
  }
  override validate(value: unknown) {
    const history = historySchema.safeParse(value)
    if (!history.success) return
    return {
      started: history.data.started,
      rows: this.restoreRows(history.data.rows),
      lastCopy: history.data.lastCopy,
      live: history.data.live,
    }
  }
  private restoreRows(rows: DiscReview[], result?: ImportResult) {
    const seen = new Set<string>()
    return rows.flatMap((row) => {
      const id = result ? result.discIds.get(row.id) : row.id
      if (!id || seen.has(id) || result?.rejectedIds.discs.has(row.id))
        return []
      const disc = this.database.discs.get(id)
      if (!disc || signature(disc) !== row.signature) return []
      seen.add(id)
      const restored = { ...row, id }
      const { preceding } = row
      if (
        row.startingKeys &&
        (row.source !== 'upgraded' ||
          !row.startingKeys.every((key) =>
            disc.substats.some((stat) => stat.key === key && stat.upgrades > 0)
          ))
      )
        restored.startingKeys = undefined
      if (
        preceding &&
        (row.source !== 'upgraded' || !isEnhancement(preceding, disc))
      )
        restored.preceding = undefined
      return [restored]
    })
  }
  // Native backups reference file IDs. Only restore after the inventory has
  // assigned each accepted copy its actual local ID.
  receive(value: unknown, result: ImportResult) {
    const parsed = section.safeParse(value)
    if (!parsed.success) return
    const rows = this.restoreRows(parsed.data.rows, result)
    const restored = new Set(rows.map((row) => row.id))
    for (const id of restored) this.changes.delete(id)
    // Keep only this slot's verified marks. Files contain local decisions.
    this.replace({
      ...this.data,
      started: true,
      rows: [...rows, ...this.data.rows.filter((row) => !restored.has(row.id))],
      lastCopy:
        Math.max(this.data.lastCopy ?? 0, parsed.data.lastCopy ?? 0) ||
        undefined,
    })
  }
  override exportZOOD(zood: IZZZDatabase) {
    zood[this.dataKey] = { rows: this.data.rows, lastCopy: this.data.lastCopy }
  }
  override importZOOD() {}
  // The initial link is a baseline. Only previously reviewed local copies
  // that still match can retain their decisions.
  baseline(rows: DiscReview[]) {
    this.changes.clear()
    this.replace({
      started: true,
      rows: this.restoreRows(rows),
      lastCopy: this.data.lastCopy,
    })
  }
  /** Last explicit game report for this linked copy, independent of local edits. */
  liveFlags(id: string) {
    if (this.database.liveImport.gameId(id)) return this.data.live?.[id]
    return undefined
  }
  // Called on the staged inventory, including for rows where no stored
  // boolean changed. A replay must not turn a default into a confirmation.
  recordLiveFlags(
    discs: ({ id: string } & z.infer<typeof flags>)[],
    ids: Record<string, string>,
    consumed?: (id: string) => boolean
  ) {
    let live = this.data.live
    for (const disc of discs) {
      if (consumed?.(disc.id)) continue
      const id = ids[disc.id]
      const old = live?.[id]
      const lock = disc.lock ?? old?.lock
      const trash = disc.trash ?? old?.trash
      if (lock === old?.lock && trash === old?.trash) continue
      if (!live || live === this.data.live) live = { ...live }
      live[id] = { lock, trash }
    }
    if (live !== this.data.live) this.replace({ ...this.data, live })
  }
  // Opening Inventory must be read-only. Track subsequent manual additions
  // in this session and persist the baseline on the next committed change.
  private watching = !!this.database.discs.size
  watch() {
    this.watching = true
  }
  completeLoad() {
    if (this.data.started) return
    this.changes.clear()
    this.replace({ started: true, rows: [] })
  }
  /** A local link survives a roll, but cannot follow an ID to another copy. */
  copyKey(row: DiscReview) {
    return `${this.database.dbIndex}.${row.id}.${row.copyId ?? 'legacy'}`
  }
  select(ids: Iterable<string>) {
    const selected = new Set(ids)
    let lastCopy = this.data.lastCopy
    const current = new Map(this.data.rows.map((row) => [row.id, row]))
    const rows: DiscReview[] = []
    for (const id of selected) {
      const disc = this.database.discs.get(id)
      if (!disc) continue
      const old = current.get(id)
      if (!old) lastCopy = nextCopyId(lastCopy)
      rows.push(
        old ?? {
          id,
          copyId: lastCopy,
          signature: signature(disc),
          source: 'selected',
        }
      )
    }
    if (rows.length)
      this.replace({
        ...this.data,
        started: true,
        lastCopy,
        rows: [
          ...rows,
          ...this.data.rows.filter((row) => !selected.has(row.id)),
        ],
      })
  }
  decide(id: string, decision: ReviewDecision) {
    const disc = this.database.discs.get(id)
    if (!disc) return
    const { level, substats } = disc
    this.replace({
      ...this.data,
      rows: this.data.rows.map((row) => {
        if (row.id !== id || row.decision === decision) return row
        const previous = {
          decision: row.decision,
          lastReviewed: row.lastReviewed,
        }
        return {
          ...row,
          decision,
          lastReviewed: { level, substats },
          previous: row.decision || row.lastReviewed ? previous : undefined,
        }
      }),
    })
  }
  undo(id: string) {
    this.replace({
      ...this.data,
      rows: this.data.rows.map((row) => {
        if (row.id !== id || !row.decision) return row
        const { decision, lastReviewed, previous, ...copy } = row
        return { ...copy, ...previous }
      }),
    })
  }

  // Coalesce all the writes of an upload or snapshot into one update.
  // A file can establish which stats survived without identifying the copy.
  // null means start a fresh review even if the stored stats didn't change.
  private changes = new Map<string, ICachedDisc | undefined | null>()
  reviewAmbiguous(ids: Set<string>) {
    if (!ids.size) return
    for (const id of ids) this.changes.set(id, null)
    this.database.notifyStore(this.flush)
  }
  observe(id: string, before?: ICachedDisc) {
    if (!before && !this.data.started && !this.watching) return
    if (!before || !this.changes.has(id)) this.changes.set(id, before)
    this.database.notifyStore(this.flush)
  }
  private flush = () => {
    const changes = this.changes
    this.changes = new Map()
    const rows = new Map(this.data.rows.map((row) => [row.id, row]))
    const incoming: DiscReview[] = []
    let lastCopy = this.data.lastCopy
    let live = this.data.live
    const forget = (id: string) => {
      if (!live?.[id]) return
      if (live === this.data.live) live = { ...live }
      delete live[id]
    }
    for (const [id, before] of changes) {
      const disc = this.database.discs.get(id)
      if (!disc) {
        rows.delete(id)
        forget(id)
        continue
      }
      const key = signature(disc)
      if (before && signature(before) === key) continue
      const old = rows.get(id)
      rows.delete(id)
      const upgraded =
        before && sameGroup(before, disc) && isEnhancement(before, disc)
      if (!upgraded) forget(id)
      if (!upgraded || !old) lastCopy = nextCopyId(lastCopy)
      incoming.push({
        id,
        copyId: upgraded && old ? old.copyId : lastCopy,
        signature: key,
        source: before === null ? 'ambiguous' : upgraded ? 'upgraded' : 'new',
        lastReviewed: upgraded ? old?.lastReviewed : undefined,
        startingKeys: upgraded
          ? before.level === 0
            ? before.substats.flatMap(({ key, upgrades }) =>
                key && upgrades > 0 ? [key] : []
              )
            : old?.startingKeys
          : undefined,
        preceding: upgraded
          ? { level: before.level, substats: before.substats }
          : undefined,
      })
    }
    this.replace({
      started: true,
      rows: [...incoming, ...rows.values()],
      lastCopy,
      live,
    })
  }
}
