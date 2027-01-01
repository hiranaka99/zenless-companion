import { enemy, enemyDebuff, ownBuff, type TagMapNodeEntries } from '../util'
import { expectOtherFormulasUnchanged } from './testEnhancedAttacks'
import { type CritMode, squad } from './testSquad'

const key = 'Seth' as const

// Core Passive text, HakushinData c89ce79, character/1271.json:1565: 80% of
// Seth's initial ATK at Core F, up to 3,000 points. Mindscape 1 (line 1585)
// raises the shield and its limit by 30%.
// The game file reads the initial ATK (`property(Attack)`):
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/f2c01253e8e48185c532a9cbe848b62e6787305d/Data/JsonBytes/NewAbility/AvatarAbility/SethAbility/Seth_UniqueSkill.json#L48-L63
describe("Seth's Shield of Firm Resolve", () => {
  const shieldBuild = (
    mindscape: number,
    stats: TagMapNodeEntries = [],
    core = 6
  ) => squad([{ key, mindscape, core, stats }])
  const shield = (view: ReturnType<typeof shieldBuild>) =>
    view.formula(key, 'core_shield')

  it.each([
    [0, 0.8],
    [1, 0.8 * 1.3],
    [6, 0.8 * 1.3],
  ])('at Mindscape %i, is initial ATK × %d', (mindscape, ratio) => {
    for (const atk of [0, 500, 2000]) {
      const view = shieldBuild(mindscape, [ownBuff.initial.atk.add(atk)])
      const initial = view.initial(key, 'atk')
      expect(initial).toBeGreaterThan(atk)
      expect(shield(view)).toBeCloseTo(initial * ratio, 6)
    }
  })

  it.each([
    [0, 0.4],
    [1, 0.5],
    [5, 0.76],
  ])('at Core level %i, is initial ATK × %d', (core, ratio) => {
    const view = shieldBuild(0, [], core)
    expect(shield(view)).toBeCloseTo(view.initial(key, 'atk') * ratio, 6)
  })

  it.each([0, 1])('at Mindscape %i, ignores +100%% combat ATK', (mindscape) => {
    const plain = shieldBuild(mindscape)
    const buffed = shieldBuild(mindscape, [ownBuff.combat.atk_.add(1)])
    expect(buffed.final(key, 'atk')).toBeCloseTo(2 * plain.final(key, 'atk'), 6)
    expect(shield(plain)).toBeGreaterThan(0)
    expect(shield(buffed)).toBeCloseTo(shield(plain), 6)
  })

  it("ignores a teammate's combat ATK buff", () => {
    const withSoukaku = (flyTheFlag: number) =>
      squad([{ key }, { key: 'Soukaku', conds: { flyTheFlag } }])
    const [plain, buffed] = [withSoukaku(0), withSoukaku(1)]
    expect(buffed.final(key, 'atk')).toBeGreaterThan(plain.final(key, 'atk'))
    expect(shield(buffed)).toBeCloseTo(shield(plain), 6)
  })

  it.each([
    [0, 3000],
    [1, 3900],
    [6, 3900],
  ])('at Mindscape %i, is limited to %i', (mindscape, limit) => {
    const view = shieldBuild(mindscape, [ownBuff.initial.atk.add(5000)])
    expect(shield(view)).toBeCloseTo(limit, 6)
  })
})

const finishingMove = 'BasicAttackLightningStrikeElectrified_1:standardDmg'

/**
 * Seth defaults to skill Lv. 16 at M5 and M6. The enemy has no DEF and
 * no Electric RES, leaving only Base DMG, DMG Bonuses and CRIT.
 */
const build = (
  mindscape: number,
  stats: TagMapNodeEntries = [],
  extra: TagMapNodeEntries = [],
  critMode: CritMode = 'nonCrit',
  skills = 12
) =>
  squad(
    [
      {
        key,
        mindscape,
        skills,
        stats,
      },
    ],
    [enemy.common.def.add(-953), ...extra],
    critMode
  )

// Mindscape 6 text, HakushinData c89ce79, character/1271.json:1615: "When Seth
// lands a Finishing Move on an enemy with Basic Attack: Lightning Strike -
// Electrified, it deals additional damage equal to 500% of his ATK. The attack
// is guaranteed to trigger a critical hit, and CRIT DMG is increased by 60%."
// Only the last hit reads combat ATK for the M6 bonus.
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/1be2b6eb2629aa62fca00dced05bb6f3e299f070/Data/JsonBytes/NewAbility/AvatarAbility/SethAbility/Seth_Talent_04.json#L16-L69
describe("Seth M6's Finishing Move", () => {
  // HakushinData c89ce79, character/1271.json:513. M3 and M5 add two
  // levels each. The 20/80 estimate comes from effective Basic Lv. 5.
  it.each(['nonCrit', 'avg', 'crit'] as const)(
    'only guarantees the last hit and adds 5 × combat ATK once in %s mode',
    (mode) => {
      for (const skills of [1, 12]) {
        const mult = 4.242 + (skills + 3) * 0.386
        for (const stats of [
          [],
          [
            ownBuff.combat.atk_.add(1),
            ownBuff.combat.crit_.add(0.35),
            ownBuff.combat.crit_dmg_.add(0.4),
          ],
        ]) {
          const m5 = build(5, stats, [], mode, skills)
          const m6 = build(6, stats, [], mode, skills)
          const rate = m6.final(key, 'crit_')
          const cd = m6.final(key, 'crit_dmg_')
          const chance = { nonCrit: 0, avg: rate, crit: 1 }[mode]
          const normal = 1 + chance * cd
          expect(
            m5.formula(key, finishingMove) / m5.final(key, 'atk')
          ).toBeCloseTo(mult * normal, 6)
          expect(
            m6.formula(key, finishingMove) / m6.final(key, 'atk')
          ).toBeCloseTo(
            0.2 * mult * normal + (0.8 * mult + 5) * (1 + cd + 0.6),
            6
          )
        }
      }
    }
  )

  it('counts flat DMG once across both hits', () => {
    for (const mindscape of [5, 6]) {
      const base = build(mindscape)
      const buffed = build(mindscape, [ownBuff.combat.flat_dmg.add(1000)])
      const mult = 4.242 + 15 * 0.386 + (mindscape === 6 ? 5 : 0)
      const raw = base.final(key, 'atk') * mult
      expect(
        buffed.formula(key, finishingMove) / base.formula(key, finishingMove)
      ).toBeCloseTo((raw + 1000) / raw, 6)
    }
  })

  // HakushinData c89ce79, character/1271.json:1591
  it('retains M2 buildup on both rows without changing Daze', () => {
    const [m1, m2] = [build(1), build(2)]
    for (const hit of [0, 1] as const) {
      const row = `BasicAttackLightningStrikeElectrified_${hit}` as const
      const buildup = `${row}:anomBuildup` as const
      const daze = `${row}:dazeBuildup` as const
      expect(m2.formula(key, buildup) / m1.formula(key, buildup)).toBeCloseTo(
        1.35,
        6
      )
      expect(m2.formula(key, daze)).toBeCloseTo(m1.formula(key, daze), 6)
    }
  })

  it('scales as a whole with Electric and Basic Attack bonuses', () => {
    const base = build(6).formula(key, finishingMove)
    const ratio = (stats: TagMapNodeEntries, extra: TagMapNodeEntries = []) =>
      build(6, stats, extra).formula(key, finishingMove) / base
    const { dmg_ } = ownBuff.combat
    const electricRes = enemy.common.res_.electric.add(0.4)
    const resRed = enemyDebuff.common.resRed_.electric.add(0.25)

    expect(ratio([dmg_.electric.add(1)])).toBeCloseTo(2, 6)
    expect(ratio(dmg_.addWithDmgType('basic', 0.2))).toBeCloseTo(1.2, 6)
    expect(ratio([], [electricRes])).toBeCloseTo(0.6, 6)
    expect(ratio([], [electricRes, resRed])).toBeCloseTo(0.85, 6)

    // Bonuses that belong to other hits
    expect(
      ratio([
        dmg_.physical.add(0.3),
        ...dmg_.addWithDmgType('exSpecial', 0.2),
        ...dmg_.addWithDmgType('chain', 0.2),
      ])
    ).toBeCloseTo(1, 6)
  })

  it.each(['nonCrit', 'avg', 'crit'] as const)(
    'is the only %s value that Mindscape 6 changes',
    (critMode) => {
      const [m5, m6] = [build(5, [], [], critMode), build(6, [], [], critMode)]
      expectOtherFormulasUnchanged(
        key,
        m5,
        m6,
        [finishingMove],
        [
          'BasicAttackLightningStrikeElectrified_0:standardDmg',
          'BasicAttackLightningStrikeElectrified_1:dazeBuildup',
          'BasicAttackLightningStrikeElectrified_1:anomBuildup',
          'UltimateJusticePrevails_0:standardDmg',
        ]
      )
    }
  )
})
