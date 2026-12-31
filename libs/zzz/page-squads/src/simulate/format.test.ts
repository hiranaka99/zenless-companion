import { clock, visitTime } from './format'

it('distinguishes rapid switches while keeping solitary timestamps short', () => {
  const visits = [0, 605, 614, 34780, 35904, 36005].map((atMs) => ({ atMs }))
  expect(visits.map((_, i) => visitTime(visits, i))).toEqual([
    '0:00',
    '0:00.605',
    '0:00.614',
    '0:35',
    '0:35.904',
    '0:36.005',
  ])
})

it('writes times with as many digits as needed', () => {
  expect([59600, 65000].map((ms) => clock(ms))).toEqual(['1:00', '1:05'])
  expect(clock(65250, 2)).toBe('1:05.25')
  expect(clock(59960, 1)).toBe('1:00.0')
})
