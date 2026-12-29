import type { ZzzDatabase } from '../Database'
import type { DataManager } from '../DataManager'
import { restoreEntry, rollback, writeEntry } from '../storageWrites'
import {
  header,
  type IdPatch,
  idsKey,
  type Link,
  linkKey,
  patchKey,
  preSyncKey,
  removalKey,
  withSlotAccount,
} from './link'

export type PreSyncBackup = {
  compressed: string
  previous: string | undefined
}

// As in buildEquip, publish only after saving all changed rows. A character
// can have a cache-only equipment change even when its stored skills match.
export function commitInventory({
  db,
  staged,
  previous,
  removals,
  link,
  replay,
  backup,
  publish,
  incremental,
}: {
  db: ZzzDatabase
  staged: ZzzDatabase
  previous: Link | 'unlinked' | undefined
  removals: readonly string[][]
  link: Link
  replay: boolean
  backup?: PreSyncBackup
  publish: () => void
  incremental?: IdPatch
}) {
  const install: (() => void)[] = []
  const notify: (() => void)[] = []
  const records = new Map<string, string>()
  const writes = new Map<string, unknown>()
  const expected = new Map<string, string | undefined>()
  function collect<K extends string, D extends string, V extends S, S>(
    current: DataManager<K, D, V, S>,
    next: DataManager<K, D, V, S>
  ) {
    const keys = incremental
      ? next.keys
      : new Set([...current.keys, ...next.keys])
    for (const id of keys) {
      const before = current.get(id)
      const after = next.get(id)
      if (before === after) continue
      const key = current.toStorageKey(id)
      expected.set(key, before && current.serialize(before))
      if (after) records.set(key, current.serialize(after))
      else writes.set(key, undefined)
      install.push(() => current.installSaved(id, after))
      notify.push(() => {
        current.trigger(
          id,
          !after ? 'remove' : before ? 'update' : 'new',
          after ?? before
        )
        if (!after) delete current.listeners[id]
      })
    }
  }
  collect(db.chars, staged.chars)
  collect(db.discs, staged.discs)
  collect(db.wengines, staged.wengines)
  collect(db.generatedBuildList, staged.generatedBuildList)
  writes.set(db.dbMeta.toStorageKey(), staged.dbMeta.get())
  expected.set(db.dbMeta.toStorageKey(), JSON.stringify(db.dbMeta.get()))
  const old = typeof previous === 'object' ? previous : undefined
  const reviews = db.discReviews
  if (!old)
    staged.discReviews.baseline(
      previous === 'unlinked' ? [] : reviews.get().rows
    )
  const history = staged.discReviews.get()
  if (history !== reviews.get()) {
    const key = reviews.toStorageKey()
    writes.set(key, history)
    expected.set(key, JSON.stringify(reviews.get()))
    install.push(() => {
      reviews.data = history
    })
    notify.push(() => reviews.trigger('update', history))
  }
  expected.set(linkKey, JSON.stringify(old ? header(old) : previous))
  // Bound mapping writes even when a session never needs a full resync.
  // Change only the staged link so a failed commit can retry the same patch.
  const changedIds = !!incremental && !!Object.keys(incremental).length
  const compact = changedIds && link.patches.length >= 32
  if (compact) {
    const ids = { ...link.ids }
    for (const patch of [...link.patches, incremental]) {
      for (const remote in patch) {
        const local = patch[remote]
        if (local === null) delete ids[remote]
        else ids[remote] = local
      }
    }
    link.ids = ids
    link.patches = []
  }
  const append = changedIds && !compact
  if (!incremental || compact) {
    expected.set(idsKey, JSON.stringify(old?.legacy ? undefined : old?.ids))
    writes.set(idsKey, link.ids)
    old?.patches.forEach((patch, i) => {
      expected.set(patchKey(i), JSON.stringify(patch))
      writes.set(patchKey(i), undefined)
    })
  } else if (append) {
    const key = patchKey(link.patches.length)
    expected.set(key, undefined)
    writes.set(key, incremental)
  }
  // Fold pending local deletions into the new link in this same transaction.
  removals.forEach((ids, i) => {
    expected.set(removalKey(i), JSON.stringify(ids))
    writes.set(removalKey(i), undefined)
  })
  expected.set(removalKey(removals.length), undefined)
  writes.set(linkKey, header(link, append))
  const undo: (() => void)[] = []
  const { storage } = db
  try {
    if (backup) expected.set(preSyncKey(db.dbIndex), backup.previous)
    if (!db.isActive()) return 'stale'
    for (const [key, raw] of expected)
      if (storage.getString(key) !== raw) return 'stale'
    if (replay && !notify.length) return 'duplicate'
    function writeJson(
      key: string,
      value: unknown,
      previous: string | undefined
    ) {
      storage.set(key, value)
      undo.push(() =>
        restoreEntry(storage, key, JSON.stringify(value), previous)
      )
    }
    if (backup !== undefined) {
      const key = preSyncKey(db.dbIndex)
      writeJson(key, backup.compressed, backup.previous)
    }
    withSlotAccount(storage, db.dbIndex, link.accountId, () => {
      for (const [key, raw] of records)
        writeEntry(storage, key, raw, undo, expected.get(key))
      // Re-inserting deleted records during a quota rollback changes order.
      // Finish the fallible writes before removing any records.
      for (const [key, value] of writes)
        if (value !== undefined) writeJson(key, value, expected.get(key))
      for (const [key, value] of writes)
        if (value === undefined)
          writeEntry(storage, key, undefined, undo, expected.get(key))
    })
  } catch {
    rollback(undo)
    return 'failed'
  }
  for (const save of install) save()
  if (append) link.patches.push(incremental)
  publish()
  db.dbMeta.publishSavedEdit(staged.dbMeta.get(), () =>
    notify.forEach((send) => send())
  )
  return 'applied'
}
