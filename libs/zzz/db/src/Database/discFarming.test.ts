// @vitest-environment jsdom

import { createTestSandboxStorage } from '@zenless-companion/common/database'
import { ZzzDatabase } from './Database'
import { openCopy, replaceWith, slotCopyHeader } from './slotCopy'
import { file, importFile, newDatabase, upload } from './uploadTestUtils'

afterEach(() => localStorage.clear())

test('an ordered watchlist survives reload, backup and a saved copy without owning any Agents', async () => {
  const db = newDatabase()
  db.discFarming.set({ manual: ['Ellen', 'Anby'] })
  const reloaded = new ZzzDatabase(1, db.storage)
  const other = new ZzzDatabase(2, createTestSandboxStorage())
  expect(other.discFarming.get().manual).toEqual([])
  importFile(other, file(reloaded))
  expect(other.discFarming.get().manual).toEqual(['Ellen', 'Anby'])
  expect(other.chars.size).toBe(0)

  const empty = other.createStaging()
  expect(await replaceWith(other, empty)).toBe(true)
  const copy = await openCopy(empty, slotCopyHeader(2)!)
  expect(copy?.discFarming.get().manual).toEqual(['Ellen', 'Anby'])
  expect(empty.discFarming.get().manual).toEqual([])
  expect(reloaded.discFarming.get().manual).toEqual(['Ellen', 'Anby'])
})

test('older uploads leave watches alone and merging appends new Agents once in file order', () => {
  const db = newDatabase()
  importFile(db, upload({}))
  expect(db.discFarming.get().manual).toEqual([])
  db.discFarming.set({ manual: ['Billy', 'Anby'] })
  importFile(db, upload({ characters: [{ key: 'Ellen' }] }, 'ZZZ-Fetcher'))
  importFile(db, upload({ discFarming: { manual: ['FutureAgent'] } }))
  expect(db.discFarming.get().manual).toEqual(['Billy', 'Anby'])

  const backup = upload({
    discFarming: { manual: ['Ellen', 'Billy', 'Nicole', 'Ellen'] },
  })
  importFile(db, backup, { keep: true })
  expect(db.discFarming.get().manual).toEqual([
    'Billy',
    'Anby',
    'Ellen',
    'Nicole',
  ])
  importFile(db, backup)
  expect(db.discFarming.get().manual).toEqual(['Ellen', 'Billy', 'Nicole'])
  importFile(db, file(newDatabase()))
  expect(db.discFarming.get().manual).toEqual([])
})

test('goal opt-outs survive a manual edit, a backup and a merge with older watches', () => {
  const db = newDatabase()
  db.discFarming.set({ ignoredGoals: ['Billy'], strictness: 'strict' })
  db.discFarming.set({ manual: ['Billy'] })
  const other = new ZzzDatabase(2, createTestSandboxStorage())
  importFile(other, file(db))
  expect(other.discFarming.get().ignoredGoals).toEqual(['Billy'])
  importFile(other, upload({ discFarming: { manual: ['Ellen'] } }), {
    keep: true,
  })
  expect(other.discFarming.get()).toMatchObject({
    manual: ['Billy', 'Ellen'],
    ignoredGoals: ['Billy'],
  })
  importFile(other, upload({ discFarming: { manual: ['Ellen'] } }))
  expect(other.discFarming.get()).toMatchObject({
    strictness: 'strict',
    ignoredGoals: ['Billy'],
  })
  importFile(other, file(newDatabase()))
  expect(other.discFarming.get().ignoredGoals).toEqual([])
})

test('strictness belongs to the database and survives backup and restore on its own', async () => {
  const db = newDatabase()
  const custom = { chance: 35, useful: 2, otherSets: true }
  db.discFarming.set({ strictness: custom })
  const reloaded = new ZzzDatabase(1, db.storage)
  const other = new ZzzDatabase(2, createTestSandboxStorage())
  expect(other.discFarming.get().strictness).toBe('balanced')
  importFile(other, file(reloaded))
  expect(other.discFarming.get().strictness).toEqual(custom)
  const empty = other.createStaging()
  expect(await replaceWith(other, empty)).toBe(true)
  const copy = await openCopy(empty, slotCopyHeader(2)!)
  expect(copy?.discFarming.get().strictness).toEqual(custom)
  expect(empty.discFarming.get().strictness).toBe('balanced')
})

test('older or invalid preferences leave local cutoffs intact and default to Balanced on a fresh slot', () => {
  const db = newDatabase()
  const custom = { chance: 100, useful: 0, otherSets: false }
  for (const strictness of [
    undefined,
    'newer',
    { ...custom, chance: 0 },
    { ...custom, chance: 101 },
    { ...custom, useful: 1.5 },
    { ...custom, useful: 5 },
    { ...custom, otherSets: 'yes' },
  ]) {
    const backup = upload({ discFarming: { manual: ['Billy'], strictness } })
    const fresh = newDatabase()
    importFile(fresh, backup)
    expect(fresh.discFarming.get()).toMatchObject({
      manual: ['Billy'],
      strictness: 'balanced',
    })
    db.discFarming.set({ strictness: custom })
    importFile(db, backup)
    expect(db.discFarming.get().strictness).toEqual(custom)
  }
  importFile(
    db,
    upload({ discFarming: { manual: ['Ellen'], strictness: 'strict' } }),
    { keep: true }
  )
  expect(db.discFarming.get()).toMatchObject({
    manual: ['Billy', 'Ellen'],
    strictness: custom,
  })
  importFile(db, upload({}, 'ZZZ-Fetcher'))
  expect(db.discFarming.get().strictness).toEqual(custom)
})
