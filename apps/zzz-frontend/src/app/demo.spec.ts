import { allDiscSlotKeys } from '@zenless-companion/zzz/consts'
import { discValidationSchema } from '@zenless-companion/zzz/schema'
import {
  getRecommendedDiscs,
  recommendedMainStats,
} from '@zenless-companion/zzz/stats/recommended-discs'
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

it('keeps a full recommended set of spare discs for every Agent but Yixuan', () => {
  const db = demoDatabase()
  const spares = db.discs.values.filter((d) => !d.location && d.level === 15)
  for (const key of db.chars.keys) {
    // Yixuan is on the watchlist with two spare discs instead.
    if (key === 'Yixuan') continue
    const picks = getRecommendedDiscs(key)
    for (const slot of allDiscSlotKeys) {
      const set = picks.sets[Number(slot) <= 4 ? 0 : 1]
      const { stats } = recommendedMainStats(picks, slot)
      expect(
        spares.some(
          (d) =>
            d.slotKey === slot &&
            d.setKey === set &&
            stats.includes(d.mainStatKey)
        ),
        `${key} · ${set} slot ${slot}`
      ).toBe(true)
    }
  }
})
