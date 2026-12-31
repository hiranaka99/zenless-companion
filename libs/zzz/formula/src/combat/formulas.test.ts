// Enable the same strict tag validation as the rest of the formula suite,
// including when this file runs alone.
import '../data/testCalculator'
import {
  allCharacterKeys,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
import {
  type CombatEvent,
  type CombatTrial,
  charTagMapNodeEntries,
  conditionalEntries,
  discTagMapNodeEntries,
  enemy,
  type FormulaRef,
  formulaCatalog,
  isDmgQ,
  loadFormulaSheets,
  own,
  replaySquadCombat,
  teamData,
  withMember,
  withPreset,
  zzzCalculatorWithEntries,
} from '..'
import { listedTargetValue } from '../data/char/listedTargetValue'
import { squadEntries } from '../data/char/testSquad'
import { ownBuff } from '../data/util'
import { damageRef } from './damageRef'
import { squadReplayer } from './formulas'

// Synthetic schedules and builds. These test equivalence to the live calculator,
// without asserting game timings, resource costs or feasible input sequences.
beforeAll(async () => {
  await loadFormulaSheets(allCharacterKeys, [])
}, 30000)

function build(
  members: readonly CharacterKey[],
  saved = false,
  extraAttack = 0
) {
  return zzzCalculatorWithEntries([
    ...teamData(members),
    ...members.flatMap((key) =>
      withMember(
        key,
        ...charTagMapNodeEntries({
          key,
          level: 60,
          promotion: 5,
          basic: 11,
          dodge: 11,
          special: 11,
          chain: 11,
          assist: 11,
          mindscape: 0,
          potential: 0,
          core: 6,
        }),
        ...discTagMapNodeEntries(
          { atk: key === members[0] ? extraAttack : 0 },
          {}
        )
      )
    ),
    enemy.common.def.add(953),
    enemy.common.stun_.add(1.5),
    enemy.common.unstun_.add(1),
    ...withPreset('preset0', own.common.critMode.add('avg')),
    ...(saved
      ? withPreset(
          'preset0',
          conditionalEntries('enemy', 'Anby', null)('isStunned', 1),
          conditionalEntries('Zhao', 'Zhao', null)('wellspringAtkLingers', 1)
        )
      : []),
  ])
}

function basic(
  owner: CharacterKey,
  atMs: number
): CombatEvent & { type: 'hit' } {
  const entry = Object.values(formulaCatalog[owner]!).find(
    (row) => row.skill === 'basic' && Object.keys(row.dims).some(isDmgQ)
  )!
  return {
    type: 'hit',
    owner,
    atMs,
    formula: {
      sheet: owner,
      name: entry.name,
      dim: Object.keys(entry.dims).find(isDmgQ)!,
    },
  }
}

it('replays a Basic from every sheet with one shared enemy and matches independent live reads', () => {
  const dimensions = new Set<string>()
  for (let i = 0; i < allCharacterKeys.length; i += 3) {
    const squad = allCharacterKeys.slice(i, i + 3)
    const calc = build(squad)
    const before = squad.map((key) => basic(key, 0))
    const result = replaySquadCombat(calc, {
      active: squad[0],
      durationMs: 2000,
      events: [
        ...before,
        { type: 'stun', atMs: 0, durationMs: 1000 },
        ...before,
      ],
    })
    expect(result.failure).toBeUndefined()
    expect(result.agents.map((a) => a.owner)).toEqual(squad)
    for (const [j, { owner, formula }] of before.entries()) {
      dimensions.add(formula.dim)
      const normal = listedTargetValue(
        calc.withTag({ preset: 'preset0' }),
        owner,
        formula.name
      )
      expect(result.ledger[j].hit?.damage, owner).toBe(normal)
      const stunned = result.ledger[j + squad.length + 1].hit!.damage
      expect(stunned, owner).toBeGreaterThan(normal)
      expect(result.agents[j].damage).toBe(normal + stunned)
    }
    expect(result.dps).toBe(result.damage / 2)
  }
  expect(dimensions).toEqual(new Set(['standardDmg', 'sheerDmg', 'sharpDmg']))
}, 30000)

it('keeps contributions separate across swaps, refresh, expiry and build changes', () => {
  // Existing 3.4 condition documented in docs/combat-events.md.
  const members = ['Anby', 'Zhao'] as const
  const calc = build(members, true)
  const hit = basic('Anby', 0)
  const buff = {
    type: 'effect',
    actor: 'Zhao',
    condition: 'wellspringAtkLingers',
    value: 1,
    durationMs: 200,
  } as const
  const trial: CombatTrial = {
    active: 'Anby',
    durationMs: 1000,
    events: [
      hit,
      { ...buff, atMs: 0 },
      hit,
      { type: 'swap', to: 'Zhao', atMs: 100 },
      { ...buff, atMs: 150 },
      { ...hit, atMs: 200, trigger: 'Zhao' },
      { ...hit, atMs: 350 },
      basic('Zhao', 350),
      { ...hit, atMs: 1000 },
    ],
  }
  const original = listedTargetValue(
    calc.withTag({ preset: 'preset0' }),
    'Anby',
    hit.formula.name
  )
  const result = replaySquadCombat(calc, trial)
  expect(result.failure).toBeUndefined()
  const hits = result.ledger.flatMap((row) => (row.hit ? [row.hit.damage] : []))
  expect(hits).toHaveLength(5)
  expect(result.uptime).toEqual([
    {
      actor: buff.actor,
      sheet: buff.actor,
      condition: buff.condition,
      activeMs: 350,
    },
  ])
  expect(result.breakdown).toHaveLength(2)
  expect(result.breakdown[0]).toMatchObject({
    count: 4,
    damage: result.agents[0].damage,
    formula: hit.formula,
  })
  expect(hits[1]).toBeGreaterThan(hits[0])
  expect(hits[2]).toBe(hits[1])
  expect(hits[3]).toBe(hits[0])
  expect(result.agents[0].fieldMs).toBe(100)
  expect(result.agents[1]).toEqual({
    owner: 'Zhao',
    fieldMs: 900,
    damage: hits[4],
  })
  expect(result.damage).toBe(hits.reduce((a, b) => a + b))
  expect(replaySquadCombat(build(members), trial)).toEqual(result)
  const alternative = replaySquadCombat(build(members, true, 500), trial)
  expect(alternative.damage).toBeGreaterThan(result.damage)
  expect(alternative.agents[1]).toEqual(result.agents[1])
  expect(replaySquadCombat(calc, trial)).toEqual(result)
  expect(
    listedTargetValue(
      calc.withTag({ preset: 'preset0' }),
      'Anby',
      hit.formula.name
    )
  ).toBe(original)
})

it('reports Daze and buildup separately and counts only the requested Anomaly damage', () => {
  const calc = build(['Piper', 'Anby'])
  const formula: FormulaRef = {
    sheet: 'Piper',
    name: 'anomalyDmgInst',
    dim: 'anomalyDmg',
  }
  const result = replaySquadCombat(calc, {
    durationMs: 2000,
    active: 'Piper',
    events: [
      basic('Piper', 0),
      { type: 'hit', owner: 'Piper', atMs: 500, formula },
      {
        type: 'hit',
        owner: 'Piper',
        trigger: 'Anby',
        atMs: 800,
        formula: { ...formula, name: 'disorderDmgInst_physical' },
      },
    ],
  })
  expect(result.failure).toBeUndefined()
  const [first, second, third] = result.ledger
  expect(first.hit?.daze).toBeGreaterThan(0)
  expect(first.hit?.buildup).toBeGreaterThan(0)
  expect(second.hit?.damage).toBeGreaterThan(0)
  expect(third.hit?.damage).toBeGreaterThan(0)
  expect(result.damage).toBe(
    first.hit!.damage + second.hit!.damage + third.hit!.damage
  )
  expect(result.agents[1].damage).toBe(0)
  // Of the Anomalies, only Disorder deals Daze: 290% of the builder's Impact.
  expect(second.hit?.daze).toBeUndefined()
  const impact = calc
    .withTag({ src: 'Piper', dst: 'Piper', preset: 'preset0' })
    .compute(own.final.impact).val
  expect(third.hit?.daze).toBeCloseTo(2.9 * impact, 6)
})

it('stops at a missing, unavailable or non-damage row without scoring the rest', () => {
  const calc = build(['Anby', 'Zhao'])
  const hit = basic('Anby', 0)
  for (const formula of [
    { ...hit.formula, name: 'missing' },
    { ...hit.formula, dim: 'dazeBuildup' },
    basic('Zhao', 0).formula,
  ]) {
    const result = replaySquadCombat(calc, {
      active: 'Anby',
      durationMs: 1000,
      events: [hit, { ...hit, formula }, hit],
    })
    expect(result.status).toBe('partial')
    expect(result.failure?.index).toBe(1)
    expect(result.ledger).toHaveLength(1)
    expect(result.dps).toBeUndefined()
  }
})

it('rejects invalid timed controls and missing squad builds', () => {
  const calc = build(['Zhao'])
  for (const [condition, value] of [
    ['missing', 1],
    ['wellspringAtkLingers', 2],
    ['chargeTime', -1],
  ] as const) {
    const result = replaySquadCombat(calc, {
      active: 'Zhao',
      durationMs: 1000,
      events: [
        {
          type: 'effect',
          actor: 'Zhao',
          atMs: 0,
          durationMs: 100,
          condition,
          value,
        },
      ],
    })
    expect(result.failure?.reason).toContain(condition)
  }
  expect(() =>
    replaySquadCombat(zzzCalculatorWithEntries(teamData(['Zhao'], [])), {
      active: 'Zhao',
      durationMs: 1000,
      events: [],
    })
  ).toThrow(/Missing build/)
})

it('has attacks that need an effect which a rotation can switch on', () => {
  const entries = squadEntries([{ key: 'Jane', potential: 6 }, { key: 'Lucy' }])
  const { available } = squadReplayer(entries, zzzCalculatorWithEntries)
  const onslaught = damageRef('Jane', 'EXSpecialAttackAerialSweepOnslaught_0')
  expect(available('Jane', onslaught)).toBe(true)
  const locked = squadEntries([{ key: 'Jane', potential: 0 }, { key: 'Lucy' }])
  expect(
    squadReplayer(locked, zzzCalculatorWithEntries).available('Jane', onslaught)
  ).toBe(false)
})

it("reads the buildup of Burnice's Afterburn from its own row", () => {
  const entries = squadEntries([{ key: 'Burnice' }, { key: 'Lucy' }])
  const { ledger } = squadReplayer(entries, zzzCalculatorWithEntries).replay({
    active: 'Lucy',
    durationMs: 1000,
    events: [
      {
        type: 'hit',
        atMs: 0,
        owner: 'Burnice',
        formula: damageRef('Burnice', 'core_afterburn_dmg'),
      },
    ],
  })
  // 0.6, raised by her Anomaly Mastery and by 65%
  expect(ledger[0].hit!.buildup).toBeGreaterThan(0.6)
  expect(ledger[0].hit!.buildup).toBeLessThan(3)
})

it("deals the Sparkles' damage in the attribute of the Flavor Match", () => {
  // This enemy resists 10% of Fire and nothing else.
  const entries = squadEntries([{ key: 'Yuzuha' }, { key: 'Lucy' }])
  const row = damageRef('Yuzuha', 'BasicAttackSugarburstSparkles_0')
  const at = (atMs: number) =>
    ({ type: 'hit', atMs, owner: 'Yuzuha', formula: row }) as const
  const match = (atMs: number, value: number) =>
    ({
      type: 'effect',
      atMs,
      actor: 'Yuzuha',
      condition: 'flavorMatch',
      value,
      durationMs: 500,
    }) as const
  const { ledger } = squadReplayer(entries, zzzCalculatorWithEntries).replay({
    active: 'Lucy',
    durationMs: 5000,
    events: [
      at(0),
      match(1000, 2),
      at(1100),
      match(2000, 5),
      at(2100),
      at(3000),
    ],
  })
  const [plain, fire, electric, after] = ledger.flatMap(({ hit }) =>
    hit ? [hit.damage] : []
  )
  expect(fire / plain).toBeCloseTo(0.9, 6)
  expect(electric).toBeCloseTo(plain, 6)
  expect(after).toBeCloseTo(plain, 6)
})

it("copies the Chromatic Tint of Velina's cyclone, which does nothing without", () => {
  const entries = squadEntries([
    { key: 'Velina', mindscape: 2 },
    { key: 'Lucy' },
  ])
  const formula = damageRef('Velina', 'SweepingCyclone_1')
  const at = (atMs: number) =>
    ({ type: 'hit', atMs, owner: 'Velina', formula }) as const
  const tint = (atMs: number, value: number) =>
    ({
      type: 'effect',
      atMs,
      actor: 'Velina',
      condition: 'chromaticTint',
      value,
      durationMs: 500,
    }) as const
  const { ledger } = squadReplayer(entries, zzzCalculatorWithEntries).replay({
    active: 'Lucy',
    durationMs: 5000,
    events: [at(0), tint(1000, 1), at(1100), tint(2000, 3), at(2100)],
  })
  const hits = ledger.flatMap(({ hit }) => (hit ? [hit] : []))
  expect(hits.map((hit) => hit.attribute)).toEqual([
    undefined,
    'fire',
    'electric',
  ])
  expect(hits[0].damage).toBe(0)
  expect(hits[1].damage).toBeGreaterThan(0)
  // This enemy resists 10% of Fire and nothing else.
  expect(hits[1].damage / hits[2].damage).toBeCloseTo(0.9, 6)
})

it("reads the Daze and buildup of Lucy's Mindscape 6 from rows of their own", () => {
  const entries = squadEntries([{ key: 'Lucy', mindscape: 6 }, { key: 'Jane' }])
  const formula = damageRef('Lucy', 'm6_dmg')
  const { ledger } = squadReplayer(entries, zzzCalculatorWithEntries).replay({
    active: 'Jane',
    durationMs: 1000,
    events: [{ type: 'hit', atMs: 0, owner: 'Lucy', formula }],
  })
  expect(ledger[0].hit!.daze).toBeGreaterThan(0)
  expect(ledger[0].hit!.buildup).toBeGreaterThan(0)
})

it('gives an effect that only one member has to nobody else', () => {
  const entries = squadEntries([{ key: 'Jane' }, { key: 'Lucy' }])
  const { replay } = squadReplayer(entries, zzzCalculatorWithEntries)
  const damage = (effect?: { onlyFor?: CharacterKey }) =>
    replay({
      active: 'Jane',
      durationMs: 1000,
      events: [
        ...(effect
          ? [
              {
                type: 'effect',
                atMs: 0,
                actor: 'Lucy',
                condition: 'cheerOn',
                value: 1,
                durationMs: 500,
                ...effect,
              } as const,
            ]
          : []),
        basic('Jane', 100),
        basic('Lucy', 100),
      ],
    }).ledger.flatMap(({ hit }) => (hit ? [hit.damage] : []))
  const [jane, lucy] = damage()
  const [bothJane, bothLucy] = damage({})
  expect(bothJane).toBeGreaterThan(jane)
  expect(bothLucy).toBeGreaterThan(lucy)
  expect(damage({ onlyFor: 'Jane' })).toEqual([bothJane, lucy])
  expect(damage({ onlyFor: 'Lucy' })).toEqual([jane, bothLucy])
})

describe('Anomaly damage', () => {
  const disorder = {
    type: 'hit',
    atMs: 0,
    owner: 'Lucy',
    formula: damageRef('Lucy', 'disorderDmgInst_fire'),
    elapsedMs: 0,
  } as const
  const deal = (
    members: Parameters<typeof squadEntries>[0],
    ...events: CombatEvent[]
  ) =>
    squadReplayer(squadEntries(members), zzzCalculatorWithEntries)
      .replay({ active: 'Lucy', durationMs: 1000, events })
      .ledger.map(({ hit }) => hit!)
  const buffed = (key: CharacterKey) => ({
    key,
    stats: ownBuff.combat.buff_.addWithDmgType('disorder', 0.5),
  })
  const piper = { ...disorder, creditTo: 'Piper' } as const

  it('takes Disorder bonuses from the Agent who causes it', () => {
    const [alone] = deal([{ key: 'Lucy' }, { key: 'Piper' }], disorder)
    const [caused] = deal([{ key: 'Lucy' }, buffed('Piper')], piper)
    const [built] = deal([buffed('Lucy'), { key: 'Piper' }], piper)
    expect(caused.damage / alone.damage).toBeCloseTo(1.5, 6)
    expect(built.damage / alone.damage).toBeCloseTo(1, 6)
  })

  it('uses the strength of its buildup, not that of the moment', () => {
    const members = [{ key: 'Lucy' as const }]
    const attack = {
      type: 'hit',
      atMs: 0,
      owner: 'Lucy',
      formula: damageRef('Lucy', 'EXSpecialAttackHomeRun_0'),
    } as const
    const [{ strength }, plain] = deal(members, attack, disorder)
    const [now, half] = [1, 0.5].map((part) => {
      const [atk, ...rest] = strength!
      return deal(members, {
        ...disorder,
        built: { by: 'Lucy', strength: [atk * part, ...rest] },
      })[0]
    })
    expect(now.damage).toBeCloseTo(plain.damage, 4)
    expect(half.damage).toBeCloseTo(plain.damage / 2, 4)
  })

  it("adds a hit's own bonuses to the strength of its buildup", () => {
    const strengths = [0, 0.5].map((bonus) => {
      const stats = ownBuff.combat.dmg_.addWithDmgType('exSpecial', bonus)
      const row = (name: string) =>
        ({
          type: 'hit',
          atMs: 0,
          owner: 'Lucy',
          formula: damageRef('Lucy', name),
        }) as const
      return deal(
        [{ key: 'Lucy', stats }],
        row('EXSpecialAttackHomeRun_0'),
        row('BasicAttackLadysBat_0')
      ).map(({ strength }) => strength![2])
    })
    const [[ex, basic], [exAfter, basicAfter]] = strengths
    expect(exAfter).toBeGreaterThan(ex)
    expect(basicAfter).toBeCloseTo(basic, 6)
  })
})
