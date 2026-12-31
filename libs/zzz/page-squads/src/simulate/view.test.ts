import {
  barMs,
  damageBars,
  digitsOf,
  ticks,
  viewFrom,
  viewOf,
  wholeFight,
  zoomed,
} from './view'

const fight = 120000

it('stays within the fight', () => {
  expect(viewFrom(-500, 10000, fight)).toEqual({ atMs: 0, endMs: 10000 })
  expect(viewFrom(115000, 10000, fight)).toEqual({
    atMs: 110000,
    endMs: fight,
  })
  expect(viewFrom(500, 999999, fight)).toEqual(wholeFight(fight))
})

it('shows some time around a very short part', () => {
  expect(viewOf({ atMs: 119000, endMs: fight }, fight)).toEqual({
    atMs: 118000,
    endMs: fight,
  })
  const part = { atMs: 47000, endMs: 63750 }
  expect(viewOf(part, fight)).toEqual(part)
})

it('zooms around the middle', () => {
  const near = zoomed(wholeFight(fight), 1 / 2, fight)
  expect(near).toEqual({ atMs: 30000, endMs: 90000 })
  expect(zoomed(near, 2, fight)).toEqual(wholeFight(fight))
  expect(zoomed({ atMs: 0, endMs: 2000 }, 1 / 2, fight)).toEqual({
    atMs: 0,
    endMs: 2000,
  })
})

it('zooms around a time, which stays where it is', () => {
  const near = zoomed(wholeFight(fight), 1 / 2, fight, 30000)
  expect(near).toEqual({ atMs: 15000, endMs: 75000 })
  expect(zoomed(near, 1 / 2, fight, 75000)).toEqual({
    atMs: 45000,
    endMs: 75000,
  })
  // The fight has nothing before its start.
  expect(zoomed(near, 1.5, fight, 75000)).toEqual({ atMs: 0, endMs: 90000 })
  const nearest = { atMs: 60000, endMs: 62000 }
  expect(zoomed(nearest, 1 / 2, fight, 60000)).toEqual(nearest)
})

it('has shorter bars and closer times when zoomed in', () => {
  const near = { atMs: 41300, endMs: 51300 }
  expect([60000, 120000, 180000].map(wholeFight).map(barMs)).toEqual([
    1000, 2000, 3000,
  ])
  expect([barMs(near), digitsOf(near)]).toEqual([250, 2])
  expect(ticks(near)).toEqual([42000, 44000, 46000, 48000, 50000])
  expect(ticks(wholeFight(fight))).toEqual([0, 30000, 60000, 90000, 120000])
})

it('adds the damage of the visible bars up', () => {
  const slices = Array.from({ length: 480 }, () => 1)
  const report = { slices, sliceMs: 250, durationMs: fight }
  const all = damageBars(report, wholeFight(fight))
  expect(all).toHaveLength(60)
  expect(all[0]).toEqual({ atMs: 0, endMs: 2000, damage: 8 })
  expect(all.reduce((sum, { damage }) => sum + damage, 0)).toBe(480)
  // Bars keep their place, so that they don't change while the view moves.
  const some = damageBars(report, { atMs: 10100, endMs: 30100 })
  expect(some[0]).toEqual({ atMs: 10000, endMs: 10500, damage: 2 })
  expect(some.at(-1)).toEqual({ atMs: 30000, endMs: 30500, damage: 2 })
})
