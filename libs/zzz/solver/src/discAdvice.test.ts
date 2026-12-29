import { pendingDiscActions } from '@zenless-companion/zzz/solver/disc-advice'
import { expect, test } from 'vitest'
import { getDiscAdvice, type WatchEvidence } from './index'

// Synthetic inputs. Shared set and slot in ZZZ 3.4 in-game recommendations,
// libs/zzz/stats/src/recommendedDiscs_gen.json, Billy and Ellen.
const piece = {
  setKey: 'WoodpeckerElectro',
  slotKey: '4',
  mainStatKey: 'crit_dmg_',
  substats: [{ key: 'atk_', upgrades: 1 }],
} satisfies Parameters<typeof getDiscAdvice>[0]
const watches: WatchEvidence[] = [
  { agent: 'Billy', trial: { status: 'done', useful: ['atk_'] } },
  { agent: 'Ellen', trial: { status: 'done', useful: ['atk_'] } },
]

test('only sufficient evidence can request a lock, and confirmation leaves the evidence intact', () => {
  expect(getDiscAdvice(piece, watches)).toMatchObject({
    verdict: 'consider',
    primary: { agent: 'Billy' },
    pendingLock: false,
  })
  const eligible: WatchEvidence[] = [
    watches[0],
    { ...watches[1], lockReason: 'immediate' },
  ]
  expect(getDiscAdvice(piece, eligible, false)).toMatchObject({
    verdict: 'lock',
    primary: { agent: 'Ellen' },
    pendingLock: true,
  })
  expect(getDiscAdvice(piece, eligible, true)).toMatchObject({
    verdict: 'lock',
    primary: { agent: 'Ellen', lockReason: 'immediate', useful: ['atk_'] },
    pendingLock: false,
  })
})

test('counts one pending lock across wearers and keeps only unfinished leveling after confirmation', () => {
  const eligible = watches.map((watch) => ({
    ...watch,
    lockReason: 'rule' as const,
  }))
  const actions = (level: number, lock?: boolean) =>
    pendingDiscActions(
      { level, rarity: 'S' },
      getDiscAdvice(piece, eligible, lock)
    )
  expect(actions(0)).toEqual(['locks', 'leveling'])
  expect(actions(0, false)).toEqual(['locks', 'leveling'])
  expect(actions(0, true)).toEqual(['leveling'])
  // S-rank maximum from discMaxLevel in libs/zzz/consts/src/disc.ts.
  expect(actions(15, false)).toEqual(['locks'])
  expect(actions(15, true)).toEqual([])
})

test('limits No match to completed checks and preserves each gap alongside a fit', () => {
  const miss = { ...piece, mainStatKey: 'hp_' as const }
  expect(getDiscAdvice(miss, watches).verdict).toBe('noMatch')
  expect(getDiscAdvice(miss, []).verdict).toBeUndefined()
  for (const status of [
    'working',
    'partial',
    'noDiscs',
    'unavailable',
    'failed',
  ] as const) {
    const incomplete: WatchEvidence[] = [
      watches[0],
      { agent: 'Ellen', trial: { status, useful: [] } },
    ]
    expect(getDiscAdvice(miss, incomplete).verdict).toBeUndefined()
    expect(getDiscAdvice(piece, incomplete)).toMatchObject({
      verdict: 'consider',
      alternatives: [{ agent: 'Ellen', trial: { status } }],
    })
  }
})

test('checks the set on fixed slots and ignores unverified rolls', () => {
  // Fixed main stats come from discSlotToMainStatKeys in libs/zzz/consts/src/disc.ts.
  const fixed = { ...piece, slotKey: '1' as const, mainStatKey: 'hp' as const }
  expect(getDiscAdvice(fixed, watches).verdict).toBe('consider')
  expect(
    getDiscAdvice({ ...fixed, setKey: 'SwingJazz' }, watches).verdict
  ).toBe('noMatch')
  expect(
    getDiscAdvice(fixed, [
      { agent: 'Billy', trial: { status: 'failed', useful: ['atk_'] } },
    ])
  ).toMatchObject({
    verdict: 'future',
    primary: { complete: false, useful: [] },
  })
})
