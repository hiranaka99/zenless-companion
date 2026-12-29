// @vitest-environment jsdom

import { createTestSandboxStorage } from '@zenless-companion/common/database'
import type { IDisc } from '@zenless-companion/zzz/schema'
import { ZzzDatabase } from './Database'
import { openCopy, replaceWith, slotCopyHeader } from './slotCopy'
import { file, importFile, newDatabase, upload } from './uploadTestUtils'

// Synthetic copies following the inventory in liveImport/reconciliation.test.
const disc: IDisc = {
  setKey: 'SwingJazz',
  slotKey: '6',
  mainStatKey: 'enerRegen_',
  rarity: 'S',
  level: 0,
  location: '',
  lock: false,
  trash: false,
  substats: [
    { key: 'atk_', upgrades: 1 },
    { key: 'crit_', upgrades: 1 },
    { key: 'hp_', upgrades: 1 },
  ],
}
const inventory = upload({ discs: [disc, disc] }, 'ZZZ-Fetcher')

it('starts with the first complete inventory and tracks each copy after that, even with Review closed', () => {
  const db = newDatabase()
  importFile(db, inventory)
  const [first, second] = db.discs.keys
  expect(db.discReviews.get().rows).toEqual([])
  db.discReviews.select([first, second, first])
  db.discReviews.decide(second, 'keep')
  importFile(db, inventory)
  db.discs.set(second, {
    location: 'Anby',
    lock: true,
    substats: [...disc.substats].reverse(),
  })
  const reloaded = new ZzzDatabase(1, db.storage)
  const third = reloaded.discs.new(disc)
  expect(reloaded.discReviews.get().rows).toMatchObject([
    { id: third, source: 'new' },
    { id: first, source: 'selected' },
    { id: second, source: 'selected', decision: 'keep' },
  ])
  reloaded.discs.set(second, {
    level: 3,
    substats: [...disc.substats, { key: 'crit_dmg_', upgrades: 1 }],
  })
  const upgraded = reloaded.discReviews.get().rows[0]
  expect(upgraded).toMatchObject({
    id: second,
    source: 'upgraded',
    lastReviewed: { level: 0, substats: disc.substats },
  })
  expect(upgraded.decision).toBeUndefined()
  expect(reloaded.discs.get(second)).toMatchObject({
    location: 'Anby',
    lock: true,
    trash: false,
  })
})

it('restores decisions only to the matching backup copies, independently of another slot and its Saved copy', async () => {
  const db = newDatabase()
  importFile(db, inventory)
  const [first, second] = db.discs.keys
  db.discReviews.select([first, second])
  db.discReviews.decide(first, 'level')
  db.discReviews.decide(second, 'later')
  const backup = file(db)
  const other = new ZzzDatabase(2, createTestSandboxStorage())
  importFile(other, backup)
  expect(other.discReviews.get()).toEqual(db.discReviews.get())
  other.discReviews.decide(first, 'reviewed')
  expect(db.discReviews.get().rows[0].decision).toBe('level')
  const empty = other.createStaging()
  expect(await replaceWith(other, empty)).toBe(true)
  expect(empty.discReviews.get().rows).toEqual([])
  const copy = await openCopy(empty, slotCopyHeader(2)!)
  expect(copy?.discReviews.get().rows).toMatchObject([
    {
      id: first,
      decision: 'reviewed',
      lastReviewed: { level: 0, substats: disc.substats },
    },
    { id: second, decision: 'later' },
  ])
  expect(await replaceWith(empty, copy!)).toBe(true)
  expect(new ZzzDatabase(2, copy!.storage).discReviews.get()).toEqual(
    other.discReviews.get()
  )
  const legacy = newDatabase()
  delete backup.discReviews
  importFile(legacy, backup)
  expect(legacy.discReviews.get().rows).toEqual([])
})

it('undoes a changed decision but never carries it over to a replacement with the same ID', () => {
  const db = newDatabase()
  importFile(db, inventory)
  const id = db.discs.keys[1]
  db.discReviews.select([id])
  db.discReviews.decide(id, 'keep')
  db.discReviews.decide(id, 'reviewed')
  db.discReviews.undo(id)
  expect(db.discReviews.get().rows[0].decision).toBe('keep')
  db.discs.remove(id)
  expect(db.discReviews.get().rows).toEqual([])
  expect(db.discs.new(disc)).toBe(id)
  db.discReviews.undo(id)
  expect(db.discReviews.get().rows[0].decision).toBeUndefined()
  db.discReviews.decide(id, 'later')
  db.discs.set(id, { setKey: 'AstralVoice' })
  const replacement = new ZzzDatabase(1, db.storage).discReviews.get().rows[0]
  expect(replacement.source).toBe('new')
  expect(replacement.decision).toBeUndefined()
  expect(replacement.lastReviewed).toBeUndefined()
})

it('uses an existing inventory as the baseline for a first upload without visiting Drive Discs', () => {
  const db = newDatabase()
  const original = db.discs.new(disc)
  const updated = upload(
    {
      discs: [
        {
          ...disc,
          level: 3,
          substats: [...disc.substats, { key: 'def_', upgrades: 1 }],
        },
        { ...disc, setKey: 'AstralVoice' },
      ],
    },
    'ZZZ-Fetcher'
  )
  importFile(db, updated)
  expect(db.discReviews.get().rows).toMatchObject([
    { id: original, source: 'upgraded' },
    { source: 'new' },
  ])
  db.discReviews.decide(original, 'keep')
  importFile(db, updated)
  expect(db.discReviews.get().rows[0].decision).toBe('keep')
})
