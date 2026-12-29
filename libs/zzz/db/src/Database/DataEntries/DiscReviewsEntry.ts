import { substatSchema } from '@zenless-companion/zzz/schema'
import { z } from 'zod'
import type { ICachedDisc, IZZZDatabase } from '../../Interfaces'
import type { ZzzDatabase } from '../Database'
import { DataEntry } from '../DataEntry'
import {
  discProgression as signature,
  sameGroup,
} from '../DataManagers/discMatching'
import type { ImportResult } from '../exim'

export const reviewDecisions = ['keep', 'level', 'later', 'reviewed'] as const
const reviewed = z.object({
  level: z.number().int().nonnegative(),
  substats: z.array(substatSchema),
})
const choice = z.object({
  decision: z.enum(reviewDecisions).optional(),
  lastReviewed: reviewed.optional(),
})
const reviewSchema = z.object({
  id: z.string(),
  signature: z.string(),
  source: z.enum(['selected', 'new', 'upgraded', 'ambiguous']),
  ...choice.shape,
  previous: choice.optional(),
})
const section = z.object({ rows: z.array(reviewSchema) })
export type DiscReview = z.infer<typeof reviewSchema>
export type ReviewDecision = (typeof reviewDecisions)[number]
type History = { started: boolean; rows: DiscReview[] }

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
    const history = section.extend({ started: z.boolean() }).safeParse(value)
    if (!history.success) return
    return {
      started: history.data.started,
      rows: this.restoreRows(history.data.rows),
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
      return [{ ...row, id }]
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
    this.replace({
      started: true,
      rows: [...rows, ...this.data.rows.filter((row) => !restored.has(row.id))],
    })
  }
  override exportZOOD(zood: IZZZDatabase) {
    zood[this.dataKey] = { rows: this.data.rows }
  }
  override importZOOD() {}
  // The initial link is a baseline. Only previously reviewed local copies
  // that still match can retain their decisions.
  baseline(rows: DiscReview[]) {
    this.changes.clear()
    this.replace({ started: true, rows: this.restoreRows(rows) })
  }
  // Opening an empty inventory starts observing manual additions, but the
  // first complete upload must still establish a baseline.
  private watching = !!this.database.discs.size
  watch() {
    this.watching = true
    if (this.database.discs.size) this.completeLoad()
  }
  completeLoad() {
    if (this.data.started) return
    this.changes.clear()
    this.replace({ started: true, rows: [] })
  }
  select(ids: Iterable<string>) {
    const selected = new Set(ids)
    const current = new Map(this.data.rows.map((row) => [row.id, row]))
    const rows: DiscReview[] = []
    for (const id of selected) {
      const disc = this.database.discs.get(id)
      if (disc)
        rows.push(
          current.get(id) ?? {
            id,
            signature: signature(disc),
            source: 'selected',
          }
        )
    }
    if (rows.length)
      this.replace({
        started: true,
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
          id,
          signature: row.signature,
          source: row.source,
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
        const { source, signature, previous } = row
        return { id, signature, source, ...previous }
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
    for (const [id, before] of changes) {
      const disc = this.database.discs.get(id)
      if (!disc) {
        rows.delete(id)
        continue
      }
      const key = signature(disc)
      if (before && signature(before) === key) continue
      const old = rows.get(id)
      rows.delete(id)
      const upgraded =
        before &&
        sameGroup(before, disc) &&
        disc.level > before.level &&
        before.substats.every((s) =>
          disc.substats.some(
            (next) => next.key === s.key && next.upgrades >= s.upgrades
          )
        )
      incoming.push({
        id,
        signature: key,
        source: before === null ? 'ambiguous' : upgraded ? 'upgraded' : 'new',
        lastReviewed: upgraded ? old?.lastReviewed : undefined,
      })
    }
    this.replace({ started: true, rows: [...incoming, ...rows.values()] })
  }
}
