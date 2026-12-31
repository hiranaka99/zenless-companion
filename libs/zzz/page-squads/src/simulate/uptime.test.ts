import { joined, uptime } from './uptime'

const period = (atMs: number, endMs: number) => ({ atMs, endMs })

it('measures the share of the fight, or of its Stuns', () => {
  const periods = [period(0, 10), period(20, 60)]
  expect(uptime(periods, [period(0, 100)])).toBe(0.5)
  expect(uptime(periods, [period(5, 15), period(50, 60)])).toBe(0.75)
  expect(uptime(periods, [])).toBe(0)
  expect(uptime([], [period(0, 100)])).toBe(0)
})

it('joins periods without a gap', () => {
  expect(joined([period(0, 5), period(5, 9), period(10, 12)])).toEqual([
    period(0, 9),
    period(10, 12),
  ])
})
