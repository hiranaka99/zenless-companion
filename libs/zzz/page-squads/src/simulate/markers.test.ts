import type { Marker } from '@zenless-companion/zzz/simulation'
import { nearest, reactionRows, skillUses } from './markers'

const common = { actor: 'Miyabi', damage: 1 } as const
const reaction = (atMs: number, kind: 'disorder' | 'shatter'): Marker => ({
  ...common,
  type: 'reaction',
  atMs,
  kind,
  attribute: 'ice',
})
const skill: Marker = {
  ...common,
  type: 'skill',
  atMs: 5,
  move: { id: 'Miyabi.Ultimate', kind: 'ult' },
  count: 1,
}

it('groups reactions by kind, and keeps skills apart', () => {
  const first = reaction(1, 'shatter')
  const second = reaction(2, 'disorder')
  const third = reaction(9, 'shatter')
  const report = { markers: [first, second, skill, third] }
  expect(reactionRows(report)).toEqual([
    { kind: 'disorder', markers: [second] },
    { kind: 'shatter', markers: [first, third] },
  ])
  expect(skillUses(report)).toEqual([{ ...skill, group: 'ult' }])
})

it('finds the closest marker in reach', () => {
  const markers = [{ atMs: 10 }, { atMs: 20 }]
  expect(nearest(markers, 14, 8)).toBe(markers[0])
  expect(nearest(markers, 16, 8)).toBe(markers[1])
  expect(nearest(markers, 40, 8)).toBeUndefined()
})
