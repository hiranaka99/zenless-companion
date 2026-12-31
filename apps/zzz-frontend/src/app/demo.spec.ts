import { discValidationSchema } from '@zenless-companion/zzz/schema'
import { demoDatabase } from './DemoProvider'

it('opens a fresh playable roster with valid gear and fictional plans and pulls', () => {
  const db = demoDatabase()
  expect(db.chars.size).toBe(30)
  expect(db.skippedUnknown).toEqual({ characters: 0, discs: 0, wengines: 0 })
  expect(db.namedSquads.size).toBe(3)
  expect(db.plans.get().plans).toHaveLength(2)
  expect(db.pullHistory.get().pulls.length).toBeGreaterThan(0)
  expect(db.accountData.get().items?.length).toBeGreaterThan(0)
  expect(db.liveImport.accountId).toBeUndefined()
  for (const disc of db.discs.values) discValidationSchema.parse(disc)
  const first = db.dbMeta.get().optCharKey!
  expect(db.chars.get(first)?.equippedWengine).toBeTruthy()
  db.dbMeta.set({ name: 'Changed' })
  expect(demoDatabase().dbMeta.get().name).toBe('Sample')
})
