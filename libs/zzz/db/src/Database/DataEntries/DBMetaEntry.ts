import { deepFreeze } from '@zenless-companion/common/util'
import {
  allCharacterKeys,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
import type { IZenlessObjectDescription } from '../../Interfaces'
import type { ZzzDatabase } from '../Database'
import { DataEntry } from '../DataEntry'

const characterKeys = new Set<string>(allCharacterKeys)

export const allServerKeys = ['america', 'europe', 'asia'] as const
/** Those of Asia and of TW, HK and MO have the same time. */
export type ServerKey = (typeof allServerKeys)[number]

/** The Notorious Hunt fights that the player ticked off. */
export type WeeklyHunts = {
  done: number
  /** The end of their week, in Unix seconds. */
  resetsAt: number
}

export type IDBMeta = {
  name: string
  lastEdit: number
  optCharKey?: CharacterKey
  /** Agents left out of gear reminders on Account. */
  skippedGearAgents?: CharacterKey[]
  /** The game server, for its reset times. */
  server?: ServerKey
  hunts?: WeeklyHunts
}

function parseHunts(raw: unknown): WeeklyHunts | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const { done, resetsAt } = raw as Partial<WeeklyHunts>
  if (!Number.isInteger(done) || !Number.isInteger(resetsAt)) return undefined
  if (done! < 0) return undefined
  return { done: done!, resetsAt: resetsAt! }
}

export class DBMetaEntry extends DataEntry<'dbMeta', IDBMeta> {
  constructor(database: ZzzDatabase, initial?: IDBMeta) {
    super(
      database,
      'dbMeta',
      (db) => ({ name: `Database ${db.dbIndex}`, lastEdit: 0 }),
      initial
    )
  }
  override validate(obj: unknown): IDBMeta | undefined {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return undefined
    const { name, lastEdit, optCharKey, skippedGearAgents, server, hunts } =
      obj as Partial<IDBMeta>
    const meta: IDBMeta = {
      name:
        typeof name === 'string' ? name : `Database ${this.database.dbIndex}`,
      lastEdit:
        typeof lastEdit === 'number' && Number.isFinite(lastEdit)
          ? lastEdit
          : 0,
    }
    if ('optCharKey' in obj)
      meta.optCharKey =
        optCharKey && characterKeys.has(optCharKey) ? optCharKey : undefined
    if (Array.isArray(skippedGearAgents))
      meta.skippedGearAgents = [
        ...new Set(skippedGearAgents.filter((key) => characterKeys.has(key))),
      ]
    if (server && allServerKeys.includes(server)) meta.server = server
    const parsedHunts = parseHunts(hunts)
    if (parsedHunts) meta.hunts = parsedHunts
    return meta
  }

  private batch: { edited?: boolean; patch?: Partial<IDBMeta> } | undefined

  batchEdits<T>(edit: () => T): T {
    if (this.batch) return edit()
    return this.database.batchNotifications(() => {
      this.batch = {}
      try {
        return edit()
      } finally {
        const { edited, patch } = this.batch
        this.batch = undefined
        if (edited) this.set({ ...patch, lastEdit: Date.now() })
        else if (patch) this.set(patch)
      }
    })
  }
  markEdited() {
    if (this.batch) this.batch.edited = true
    else this.set({ lastEdit: Date.now() })
  }
  /** Counts as an edit, so other tabs and the backup get it too. */
  trackHunts(patch: Pick<IDBMeta, 'server' | 'hunts'>) {
    this.set({ ...patch, lastEdit: Date.now() })
  }
  setGearReminders(keys: CharacterKey[], enabled: boolean) {
    const skipped = new Set(this.data.skippedGearAgents)
    for (const key of keys) {
      if (enabled) skipped.delete(key)
      else skipped.add(key)
    }
    this.set({ skippedGearAgents: [...skipped], lastEdit: Date.now() })
  }
  /** The equipment transaction saved this timestamp alongside the gear. */
  publishSavedEdit(meta: IDBMeta, notify: () => void) {
    this.database.batchNotifications(() => {
      const previous = this.batch
      this.batch = {}
      this.data = meta
      try {
        notify()
        this.trigger('update', meta)
      } finally {
        this.batch = previous
      }
    })
  }
  /** Brings in another tab's last-used Agent without reloading the slot. */
  syncOptCharKey() {
    if (!this.database.isCurrent()) return
    const raw = this.database.storage.getString(this.toStorageKey())
    if (!raw) return
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      return
    }
    const valid = this.validate(parsed)
    if (!valid || valid.optCharKey === this.data.optCharKey) return
    const next = this.toCache({
      ...this.deCache(this.data),
      optCharKey: valid.optCharKey,
    })
    if (!next) return
    deepFreeze(next)
    this.data = next
    this.trigger('update', next)
  }
  override importZOOD(zoodDb: IZenlessObjectDescription): void {
    const data = zoodDb[this.dataKey]
    if (data) {
      // Don't copy over lastEdit data
      const { lastEdit, ...rest } = data as IDBMeta
      if (this.batch) this.batch.patch = rest
      else this.set(rest)
    }
  }
}

/**
 * The fights done this week. Undefined for a player who never ticked one, as
 * nothing is known then.
 */
export function huntsDone(
  hunts: WeeklyHunts | undefined,
  now: number
): number | undefined {
  return hunts && (hunts.resetsAt > now ? hunts.done : 0)
}
