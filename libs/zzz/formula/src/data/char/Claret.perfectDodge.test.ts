import { expect, it } from 'vitest'
import { ownBuff } from '../util'
import { squad } from './testSquad'

const key = 'Claret'
const starforging = 'BasicAttackBloodbloomOathStarforging'
const rows = [
  ...[0, 1, 2, 3].map((hit) => `${starforging}_${hit}`),
  'BasicAttackBloodbloomOathSubduingAxe_0',
]

// ZZZ 3.4, HakushinData c89ce79 character/1611.json:232,455–669,
// 2018,2102,2140. #12 Q6: only the remaining axe hits or the landing
// increased. A pre-existing 30% bonus makes the ratio 1.45/1.30.
it.each([
  ['no dodge', {}, [0, 0, 0, 0, 0]],
  ['retreat', { retreatHits: 8 }, [0, 15, 0, 0, 0]],
  ['late retreat', { retreatHits: 3 }, [0, (15 * 3) / 8, 0, 0, 0]],
  ['leap', { leapDodge: 1 }, [0, 0, 0, 15, 0]],
  ['both windows', { retreatHits: 8, leapDodge: 1 }, [0, 15, 0, 15, 0]],
  ['Subduing Axe', { subduingAxeDodge: 1 }, [0, 0, 0, 0, 15]],
] as const)('scopes the Core bonus to %s', (_, conds, bonuses) => {
  const member = { key, skills: 12, core: 6 } as const
  const base = squad([member])
  const boosted = squad([
    {
      ...member,
      conds,
      stats: [ownBuff.combat.dmg_.electric.add(0.3)],
    },
  ])
  rows.forEach((row, i) => {
    const hit = `${row}:sharpDmg`
    expect(boosted.formula(key, hit) / base.formula(key, hit), row).toBeCloseTo(
      1.3 + bonuses[i] / 100,
      8
    )
  })
})

it('adds M4 to both parts of the third attack independently of the dodge', () => {
  const member = { key, skills: 1, core: 0 } as const
  const base = squad([{ ...member, mindscape: 3 }])
  const dodged = squad([
    {
      ...member,
      mindscape: 4,
      conds: { retreatHits: 8, leapDodge: 1 },
    },
  ])
  rows.forEach((row, i) => {
    const hit = `${row}:sharpDmg`
    expect(dodged.formula(key, hit) / base.formula(key, hit), row).toBeCloseTo(
      [1, 1.15, 1.2, 1.35, 1][i],
      8
    )
  })
})
