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
    { id: second, source: 'selected' },
  ])
  reloaded.discs.set(second, {
    level: 3,
    substats: [...disc.substats, { key: 'crit_dmg_', upgrades: 1 }],
  })
  const upgraded = reloaded.discReviews.get().rows[0]
  expect(upgraded).toMatchObject({
    id: second,
    source: 'upgraded',
    preceding: { level: 0, substats: [...disc.substats].reverse() },
  })
  expect(reloaded.discs.get(second)).toMatchObject({
    location: 'Anby',
    lock: true,
    trash: false,
  })
})

it('restores reviews only to the matching backup copies, independently of another slot and its Saved copy', async () => {
  const db = newDatabase()
  importFile(db, inventory)
  const [first, second] = db.discs.keys
  db.discReviews.select([first, second])
  const backup = file(db)
  const other = new ZzzDatabase(2, createTestSandboxStorage())
  importFile(other, backup)
  expect(other.discReviews.get()).toEqual(db.discReviews.get())
  const added = other.discs.new(disc)
  expect(db.discReviews.get().rows).toHaveLength(2)
  const empty = other.createStaging()
  expect(await replaceWith(other, empty)).toBe(true)
  expect(empty.discReviews.get().rows).toEqual([])
  const copy = await openCopy(empty, slotCopyHeader(2)!)
  expect(copy?.discReviews.get().rows).toMatchObject([
    { id: added, source: 'new' },
    { id: first, source: 'selected' },
    { id: second, source: 'selected' },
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

it('loads reviews from versions that also saved a decision', () => {
  const db = newDatabase()
  importFile(db, inventory)
  db.discReviews.select(db.discs.keys)
  const saved = db.discReviews.get()
  const choice = {
    decision: 'later',
    lastReviewed: { level: 0, substats: disc.substats },
  }
  const older = {
    ...saved,
    rows: saved.rows.map((row) => ({ ...row, ...choice, previous: choice })),
  }
  const backup = file(db, { discReviews: older })
  const restored = newDatabase()
  importFile(restored, backup)
  expect(restored.discReviews.get().rows).toEqual(saved.rows)
  db.storage.set('zzz_discReviews', older)
  expect(new ZzzDatabase(1, db.storage).discReviews.get()).toEqual(saved)
})

it('never carries a review over to a replacement with the same ID', () => {
  const db = newDatabase()
  importFile(db, inventory)
  const id = db.discs.keys[1]
  db.discReviews.select([id])
  db.discs.remove(id)
  expect(db.discReviews.get().rows).toEqual([])
  expect(db.discs.new(disc)).toBe(id)
  expect(db.discReviews.get().rows[0].source).toBe('new')
  db.discReviews.select([id])
  db.discs.set(id, { setKey: 'AstralVoice' })
  const reloaded = new ZzzDatabase(1, db.storage)
  expect(reloaded.discReviews.get().rows[0].source).toBe('new')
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
  const reviewed = db.discReviews.get()
  importFile(db, updated)
  expect(db.discReviews.get()).toEqual(reviewed)
})

it('reviews the whole group afresh when an upload upgrades one of two identical copies', () => {
  const db = newDatabase()
  importFile(db, inventory)
  const [first, second] = db.discs.keys
  db.discs.set(first, { location: 'Anby' })
  db.discs.set(second, { location: 'Nicole' })
  db.discReviews.select([first, second])
  const upgraded = {
    ...disc,
    level: 3,
    substats: [...disc.substats, { key: 'crit_dmg_', upgrades: 1 }],
  }
  const changed = upload({ discs: [upgraded, disc] }, 'ZZZ-Fetcher')
  importFile(db, changed)
  expect(db.discs.values.find((copy) => copy.level === 3)?.location).toBe('')
  const reviewed = db.discReviews.get()
  expect(reviewed.rows.map((row) => row.source)).toEqual([
    'ambiguous',
    'ambiguous',
  ])
  importFile(db, upload({ discs: [disc, upgraded] }, 'ZZZ-Fetcher'))
  expect(db.discReviews.get()).toEqual(reviewed)
  const restored = newDatabase()
  importFile(restored, file(db))
  expect(restored.discReviews.get()).toEqual(reviewed)
})

it('starts a new baseline when the file identifies another account, even for identical discs', () => {
  const db = newDatabase()
  const account = (obtainedAt: number) => ({
    version: 1,
    agents: [{ id: 1011, obtainedAt }],
  })
  db.accountData.receive(account(1))
  const id = db.discs.new({ ...disc, location: 'Anby', lock: true })
  db.discReviews.select([id])
  const replacement = upload(
    {
      accountData: account(2),
      discs: [
        { ...disc, lock: undefined },
        { ...disc, setKey: 'AstralVoice' },
      ],
    },
    'ZZZ-Fetcher'
  )
  expect(importFile(db, replacement).accountData?.otherAccount).toBe(true)
  expect(db.discReviews.get().rows).toEqual([])
  expect(db.discs.values).toMatchObject([
    { location: '', lock: false },
    { location: '', lock: false },
  ])
  expect(db.chars.get('Anby')?.equippedDiscs[6]).toBeFalsy()
})

it('does not give a review or wearer to one of two possible enhancements based on file order', () => {
  const db = newDatabase()
  const original = db.discs.new({ ...disc, location: 'Anby' })
  db.discReviews.select([original])
  const upgrades = ['def_', 'crit_dmg_'].map((key) => ({
    ...disc,
    level: 3,
    substats: [...disc.substats, { key, upgrades: 1 }],
  }))
  importFile(db, upload({ discs: upgrades }, 'ZZZ-Fetcher'))
  expect(db.discReviews.get().rows.map((row) => row.source)).toEqual([
    'ambiguous',
    'ambiguous',
  ])
  expect(db.discs.values.map((copy) => copy.location)).toEqual(['', ''])
  expect(db.chars.get('Anby')?.equippedDiscs[6]).toBeFalsy()
  const reviewed = db.discReviews.get()
  importFile(db, upload({ discs: upgrades.reverse() }, 'ZZZ-Fetcher'))
  expect(db.discReviews.get()).toEqual(reviewed)
})

it('counts only the extra identical copy when an older file reorders stats and omits flags', () => {
  const db = newDatabase()
  importFile(db, inventory)
  const [first, second] = db.discs.keys
  db.discs.set(first, { location: 'Anby', lock: true })
  db.discReviews.select([first, second])
  const legacy = {
    ...disc,
    substats: [...disc.substats].reverse(),
    lock: undefined,
    trash: undefined,
  }
  const expanded = upload({ discs: [legacy, legacy, legacy] }, 'Scanner')
  importFile(db, expanded)
  expect(db.discReviews.get().rows).toMatchObject([
    { id: db.discs.keys[2], source: 'new' },
    { id: first, source: 'selected' },
    { id: second, source: 'selected' },
  ])
  expect(db.discs.get(first)).toMatchObject({ location: 'Anby', lock: true })
  const before = db.discReviews.get()
  importFile(db, expanded)
  expect(db.discReviews.get()).toEqual(before)
})

it('retains the preceding confirmed observation across imports and backups', () => {
  const db = newDatabase()
  const load = (level: number, lock = true) =>
    importFile(
      db,
      upload(
        {
          discs: [
            {
              ...disc,
              level,
              lock,
              substats: level
                ? [...disc.substats, { key: 'crit_dmg_', upgrades: level / 3 }]
                : disc.substats,
            },
          ],
        },
        'ZZZ-Fetcher'
      )
    )
  load(0)
  const [id] = db.discs.keys
  db.discReviews.select([id])
  load(3)
  load(6)
  const preceding = {
    level: 3,
    substats: [...disc.substats, { key: 'crit_dmg_', upgrades: 1 }],
  }
  expect(db.discReviews.get().rows).toMatchObject([
    { id, source: 'upgraded', preceding },
  ])
  load(6, false)
  load(6, false)
  const restored = newDatabase()
  importFile(restored, file(db))
  expect(restored.discReviews.get().rows).toMatchObject([
    { source: 'upgraded', preceding },
  ])
})

it('ignores a contradictory observation in a backup without losing the review', () => {
  const db = newDatabase()
  const id = db.discs.new(disc)
  db.discReviews.select([id])
  db.discs.set(id, {
    level: 3,
    substats: [...disc.substats, { key: 'crit_dmg_', upgrades: 1 }],
  })
  const backup = file(db)
  const [row] = backup.discReviews.rows
  row.preceding.substats[0].upgrades = 2
  const restored = newDatabase()
  importFile(restored, backup)
  const [copy] = restored.discReviews.get().rows
  expect(copy.source).toBe('upgraded')
  expect(copy.preceding).toBeUndefined()
})

it('dismisses only the chosen copies until their stats change, across reloads and imports', () => {
  const db = newDatabase()
  importFile(db, inventory)
  const [first, second] = db.discs.keys
  db.discReviews.select([first, second])
  db.discReviews.dismiss([first])
  importFile(db, inventory)
  db.discs.set(first, { location: 'Anby', lock: true })
  const reloaded = new ZzzDatabase(1, db.storage)
  expect(reloaded.discs.keys).toEqual([first, second])
  expect(reloaded.discReviews.get().rows).toMatchObject([{ id: second }])
  reloaded.discs.set(first, {
    level: 3,
    substats: [...disc.substats, { key: 'crit_dmg_', upgrades: 1 }],
  })
  expect(reloaded.discReviews.get().rows).toMatchObject([
    { id: first, source: 'upgraded' },
    { id: second, source: 'selected' },
  ])
})

it('undoes a dismissal in place without replacing newer reviews or reviving deleted discs', () => {
  const db = newDatabase()
  importFile(db, inventory)
  const [first, second] = db.discs.keys
  const third = db.discs.new({ ...disc, setKey: 'AstralVoice' })
  const fourth = db.discs.new({ ...disc, setKey: 'PufferElectro' })
  db.discReviews.select([first, second, third, fourth])
  const before = db.discReviews.get().rows
  db.discReviews.dismiss([second])()
  expect(db.discReviews.get().rows).toEqual(before)

  const undo = db.discReviews.dismiss([first, second, third])
  db.discs.remove(third)
  db.discs.set(second, {
    level: 3,
    substats: [...disc.substats, { key: 'crit_dmg_', upgrades: 1 }],
  })
  undo()
  expect(db.discReviews.get().rows).toMatchObject([
    { id: second, source: 'upgraded' },
    { id: first, source: 'selected' },
    { id: fourth, source: 'new' },
  ])
})
