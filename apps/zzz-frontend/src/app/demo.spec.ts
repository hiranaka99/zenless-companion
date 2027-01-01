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

it('starts Yixuan on the watchlist with two spare Yunkui Tales upgrades', () => {
  const db = demoDatabase()
  const agent = db.chars.get('Yixuan')!
  expect(db.discFarming.get().manual).toContain(agent.key)
  expect(agent).toMatchObject({ mindscape: 0, core: 6, special: 12 })
  expect(db.wengines.get(agent.equippedWengine)).toMatchObject({
    key: 'QingmingBirdcage',
    phase: 1,
  })
  const equipped = allDiscSlotKeys.map(
    (slot) => db.discs.get(agent.equippedDiscs[slot])!
  )
  expect(equipped.map((d) => [d.setKey, d.mainStatKey])).toEqual([
    ['YunkuiTales', 'hp'],
    ['YunkuiTales', 'atk'],
    ['YunkuiTales', 'def'],
    ['YunkuiTales', 'crit_dmg_'],
    ['WoodpeckerElectro', 'ether_dmg_'],
    ['WoodpeckerElectro', 'hp_'],
  ])
  const spares = db.discs.values.filter(
    (d) => !d.location && d.setKey === 'YunkuiTales'
  )
  expect(spares.map((d) => d.slotKey).sort()).toEqual(['1', '3'])
  for (const disc of [...equipped, ...spares])
    expect(disc).toMatchObject({
      level: 15,
      rarity: 'S',
      lock: false,
      trash: false,
    })
})

it('keeps a full recommended set of spare discs for every other Agent', () => {
  const db = demoDatabase()
  const spares = db.discs.values.filter((d) => !d.location && d.level === 15)
  for (const key of db.chars.keys) {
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
