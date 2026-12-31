import { visitTime } from './format'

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
