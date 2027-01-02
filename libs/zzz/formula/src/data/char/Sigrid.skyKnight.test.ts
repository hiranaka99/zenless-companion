import { conditionalEntries, enemy, enemyDebuff, ownBuff } from '../util'
import { type CritMode, squad } from './testSquad'

const key = 'Sigrid'
const basic = 'BasicAttackFrostTippedSpear_0:standardDmg'

describe('Sigrid — Sky Knight', () => {
  // 3.4 Core table, independently verified against the production overrides in #157.
  it.each(Array.from([0.33, 0.39, 0.44, 0.5, 0.55, 0.61, 0.66].entries()))(
    'grants combat CRIT Rate at Core level %i without changing initial stats',
    (core, bonus) => {
      const off = squad([{ key, core }])
      const on = squad([{ key, core, conds: { skyKnight: 1 } }])
      expect(on.initial(key, 'crit_')).toBeCloseTo(off.initial(key, 'crit_'))
      expect(on.final(key, 'crit_')).toBeCloseTo(
        off.final(key, 'crit_') + bonus
      )
    }
  )

  it('caps average DMG and leaves forced non-critical hits unchanged at Core F', () => {
    const hit = (skyKnight: number, extraCrit = 0, mode: CritMode = 'avg') =>
      squad(
        [
          {
            key,
            conds: { skyKnight },
            stats: [ownBuff.initial.crit_.add(extraCrit)],
          },
        ],
        [],
        mode
      ).formula(key, basic)
    const toCap = 1 - squad([{ key }]).final(key, 'crit_') - 0.66
    expect(hit(1)).toBeGreaterThan(hit(0))
    expect(hit(1, toCap - 0.01)).toBeLessThan(hit(1, toCap))
    expect(hit(1, toCap)).toBeCloseTo(hit(1, toCap + 0.1))
    expect(hit(1, toCap)).toBeCloseTo(hit(0, 0, 'crit'))
    expect(hit(1, 0, 'nonCrit')).toBeCloseTo(hit(0, 0, 'nonCrit'))
  })

  it('adds 20% Stun DMG in stance to an already raised multiplier, for Sigrid only', () => {
    const build = (aerialPatrolSpear: number) =>
      squad(
        [{ key, conds: { aerialPatrolSpear } }, { key: 'Yanagi' }],
        [
          conditionalEntries('enemy', key, null)('isStunned', 1),
          conditionalEntries('enemy', 'Yanagi', null)('isStunned', 1),
          enemyDebuff.common.stun_.add(0.3),
        ]
      )
    const [off, on] = [build(0), build(1)]
    expect(on.calc.compute(enemy.common.stun_).val).toBeCloseTo(1.8)
    for (const hit of [basic, 'standardDmgInst'] as const)
      expect(on.formula(key, hit) / off.formula(key, hit)).toBeCloseTo(2 / 1.8)
    expect(on.formula('Yanagi', 'standardDmgInst')).toBeCloseTo(
      off.formula('Yanagi', 'standardDmgInst')
    )
  })

  it.each([3, 4])(
    'ties the M4 DMG bonus to the timed effect at M%i',
    (mindscape) => {
      const build = (skyKnight: number) =>
        squad(
          [
            {
              key,
              mindscape,
              conds: { skyKnight },
              stats: [ownBuff.combat.common_dmg_.add(0.3)],
            },
            { key: 'Yanagi' },
          ],
          [],
          'nonCrit'
        )
      const off = build(0)
      const on = build(1)
      expect(on.formula(key, basic) / off.formula(key, basic)).toBeCloseTo(
        mindscape < 4 ? 1 : 1.48 / 1.3
      )
      expect(on.formula('Yanagi', 'standardDmgInst')).toBeCloseTo(
        off.formula('Yanagi', 'standardDmgInst')
      )
    }
  )
})
