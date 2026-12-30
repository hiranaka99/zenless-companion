import type { Visit } from '@zenless-companion/zzz/simulation'
import { fightParts } from './fightParts'

const visit = (atMs: number): Visit => ({
  key: 'Lucy',
  atMs,
  endMs: atMs + 1000,
  stunned: false,
  moves: [],
})

describe('fightParts', () => {
  it('splits a fight at its Stuns', () => {
    expect(
      fightParts({
        durationMs: 60000,
        stuns: [{ atMs: 20000, endMs: 30000 }],
        visits: [0, 20000, 30000].map(visit),
      })
    ).toEqual([
      { atMs: 0, endMs: 20000, stunned: false },
      { atMs: 20000, endMs: 30000, stunned: true },
      { atMs: 30000, endMs: 60000, stunned: false },
    ])
  })

  it('leaves out a part in which nobody enters', () => {
    expect(
      fightParts({
        durationMs: 30000,
        stuns: [{ atMs: 20000, endMs: 30000 }],
        visits: [0, 21000].map(visit),
      }).map((part) => part.stunned)
    ).toEqual([false, true])
  })
})
