import { ZzzDatabase } from './Database'
import { file, importFile, newDatabase, upload } from './uploadTestUtils'

afterEach(() => {
  localStorage.clear()
})

const hunts = { done: 2, resetsAt: 1_798_426_800 }

test('ticked hunts count as an edit and survive a reload', () => {
  const db = newDatabase()
  db.dbMeta.trackHunts({ server: 'europe', hunts })
  expect(db.dbMeta.get().lastEdit).toBeGreaterThan(0)
  expect(new ZzzDatabase(1, db.storage).dbMeta.get()).toMatchObject({
    server: 'europe',
    hunts,
  })
})

test('a file without ticked hunts keeps the stored ones', () => {
  const db = newDatabase()
  db.dbMeta.trackHunts({ server: 'europe', hunts })
  importFile(db, upload({}))
  expect(db.dbMeta.get()).toMatchObject({ server: 'europe', hunts })
  const other = newDatabase()
  importFile(other, file(db))
  expect(other.dbMeta.get()).toMatchObject({ server: 'europe', hunts })
})

test('damaged values are left out', () => {
  const { dbMeta } = newDatabase()
  for (const damaged of [
    { server: 'moon', hunts: { done: 1.5, resetsAt: 5 } },
    { server: 1, hunts: { done: -1, resetsAt: 5 } },
    { hunts: { done: 1 } },
    { hunts: null },
  ])
    expect(dbMeta.validate(damaged)).toEqual({
      name: 'Database 1',
      lastEdit: 0,
    })
})
