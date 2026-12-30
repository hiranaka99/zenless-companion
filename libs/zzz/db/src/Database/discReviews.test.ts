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

it('reviews the whole group afresh when an upload upgrades one of two identical copies', () => {
  const db = newDatabase()
  importFile(db, inventory)
  const [first, second] = db.discs.keys
  db.discs.set(first, { location: 'Anby' })
  db.discs.set(second, { location: 'Nicole' })
  db.discReviews.select([first, second])
  db.discReviews.decide(first, 'keep')
  db.discReviews.decide(second, 'level')
  const upgraded = {
    ...disc,
    level: 3,
    substats: [...disc.substats, { key: 'crit_dmg_', upgrades: 1 }],
  }
  const changed = upload({ discs: [upgraded, disc] }, 'ZZZ-Fetcher')
  importFile(db, changed)
  expect(db.discs.values.find((copy) => copy.level === 3)?.location).toBe('')
  const rows = db.discReviews.get().rows
  expect(rows).toHaveLength(2)
  for (const row of rows) {
    expect(row.source).toBe('ambiguous')
    expect(row.decision).toBeUndefined()
    expect(row.lastReviewed).toBeUndefined()
  }
  db.discReviews.decide(first, 'reviewed')
  const reviewed = db.discReviews.get()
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
  db.discReviews.decide(id, 'level')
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

it('does not give a decision or wearer to one of two possible enhancements based on file order', () => {
  const db = newDatabase()
  const original = db.discs.new({ ...disc, location: 'Anby' })
  db.discReviews.select([original])
  db.discReviews.decide(original, 'level')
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
  expect(db.discReviews.get().rows.every((row) => !row.lastReviewed)).toBe(true)
  expect(db.discs.values.map((copy) => copy.location)).toEqual(['', ''])
  expect(db.chars.get('Anby')?.equippedDiscs[6]).toBeFalsy()
  db.discReviews.decide(original, 'keep')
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
  db.discReviews.decide(first, 'level')
  db.discReviews.decide(second, 'keep')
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
    { id: first, decision: 'level' },
    { id: second, decision: 'keep' },
  ])
  expect(db.discs.get(first)).toMatchObject({ location: 'Anby', lock: true })
  const before = db.discReviews.get()
  importFile(db, expanded)
  expect(db.discReviews.get()).toEqual(before)
})

it('retains the preceding confirmed observation apart from decisions across imports and backups', () => {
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
  db.discReviews.decide(id, 'reviewed')
  load(3)
  load(6)
  const preceding = {
    level: 3,
    substats: [...disc.substats, { key: 'crit_dmg_', upgrades: 1 }],
  }
  expect(db.discReviews.get().rows).toMatchObject([
    {
      id,
      source: 'upgraded',
      lastReviewed: { level: 0 },
      preceding,
    },
  ])
  expect(db.discReviews.get().rows[0].decision).toBeUndefined()
  db.discReviews.decide(id, 'keep')
  load(6, false)
  load(6, false)
  const restored = newDatabase()
  importFile(restored, file(db))
  expect(restored.discReviews.get().rows).toMatchObject([
    { decision: 'keep', preceding },
  ])
  restored.discReviews.undo(restored.discs.keys[0])
  expect(restored.discReviews.get().rows[0]).toMatchObject({
    lastReviewed: { level: 0 },
    preceding,
  })
})

it('ignores a contradictory observation in a backup without losing the review', () => {
  const db = newDatabase()
  const id = db.discs.new(disc)
  db.discReviews.select([id])
  db.discs.set(id, {
    level: 3,
    substats: [...disc.substats, { key: 'crit_dmg_', upgrades: 1 }],
  })
  db.discReviews.decide(id, 'keep')
  const backup = file(db)
  const [row] = backup.discReviews.rows
  row.preceding.substats[0].upgrades = 2
  const restored = newDatabase()
  importFile(restored, backup)
  const [copy] = restored.discReviews.get().rows
  expect(copy.decision).toBe('keep')
  expect(copy.preceding).toBeUndefined()
})
