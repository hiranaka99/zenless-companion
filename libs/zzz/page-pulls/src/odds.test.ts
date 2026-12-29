import { type Goal, targetOdds } from './odds'

const none = { copies: 0, pity: 0, guaranteed: false }
const one = { ...none, copies: 1 }
const sure = { ...one, guaranteed: true }
const odds = (pulls: number, agent: Goal, engine = none) =>
  targetOdds(pulls, agent, engine).chance

test('uses one budget and counts every way to finish both targets', () => {
  expect(odds(1, one, one)).toBe(0)
  expect(odds(2, one, one)).toBeCloseTo(0.006 * 0.5 * 0.01 * 0.75, 12)
  // 1 + 1, 1 + 2, 2 + 1. No need to spend the last pull after 1 + 1.
  expect(odds(3, sure, sure)).toBeCloseTo(0.006 * 0.01 * (1 + 0.99 + 0.994), 12)
})

test('starts soft pity on the right pull for each channel', () => {
  expect(odds(1, { ...sure, pity: 72 })).toBe(0.006)
  expect(odds(1, { ...sure, pity: 73 })).toBeCloseTo(0.066)
  expect(odds(1, none, { ...sure, pity: 63 })).toBe(0.01)
  expect(odds(1, none, { ...sure, pity: 64 })).toBeCloseTo(0.07)
})

test('resets pity after a miss and the featured guarantee after a win', () => {
  expect(odds(2, { ...one, pity: 89 })).toBeCloseTo(0.5 + 0.5 * 0.006, 12)
  expect(odds(2, none, { ...sure, copies: 2, pity: 79 })).toBeCloseTo(
    0.01 * 0.75,
    12
  )
  expect(odds(2, { ...one, pity: 89 }, { ...one, pity: 79 })).toBe(0.375)
})

test('counts only the copies still needed, up to both maximum targets', () => {
  expect(targetOdds(0, none, none)).toEqual({ chance: 1, worstCase: 0 })
  expect(targetOdds(0, one, one)).toEqual({ chance: 0, worstCase: 340 })
  expect(targetOdds(2, { ...sure, pity: 89 }, { ...sure, pity: 79 })).toEqual({
    chance: 1,
    worstCase: 2,
  })
  const agent = { ...sure, copies: 7, pity: 42 }
  const engine = { ...one, copies: 5, pity: 30 }
  const worstCase = 48 + 6 * 180 + 5 * 160 - 30
  expect(targetOdds(worstCase, agent, engine)).toEqual({ chance: 1, worstCase })
  expect(odds(worstCase - 1, agent, engine)).toBeCloseTo(1, 12)
})
