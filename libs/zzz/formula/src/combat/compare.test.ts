import '../data/testCalculator'
import type { CharacterKey, WengineKey } from '@zenless-companion/zzz/consts'
import {
  type CombatHit,
  compareSquadRotation,
  loadFormulaSheets,
  ownBuff,
  type Rotation,
  type RotationAction,
  replaySquadRotation,
  type TagMapNodeEntries,
  wengineTagMapNodeEntries,
  zzzCalculatorWithEntries,
} from '..'
import { type SquadMember, squadEntries } from '../data/char/testSquad'
import { squadReplayer } from './formulas'

// Synthetic builds and, except for Soldier 11's EX Special, assumed timings.
// They show that a rotation resolves and compares. They don't rate anyone.
beforeAll(async () => {
  await loadFormulaSheets(
    [
      'Soldier11',
      'Lucy',
      'Norma',
      'Piper',
      'Burnice',
      'Manato',
      'Sunbringer',
      'Rina',
    ],
    ['TheBrimstone', 'SteelCushion', 'KaboomTheCannon']
  )
}, 30000)

const hit = (
  owner: CharacterKey,
  name: string,
  atMs: RotationAction['durationMs'],
  dim: CombatHit['formula']['dim'] = 'standardDmg',
  share?: number
) =>
  ({
    type: 'hit',
    owner,
    atMs,
    formula: { sheet: owner, name, dim },
    ...(share && { share }),
  }) as const
const wengine = (key: WengineKey, phase: 1 | 5 = 1) =>
  wengineTagMapNodeEntries({ key, phase, level: 60, modification: 5 })
const plus = (stat: 'atk' | 'anomProf' | 'enerRegen' | 'hp', value: number) =>
  ownBuff.initial[stat].add(value)
const squad = (
  ...members: [key: CharacterKey, ...stats: TagMapNodeEntries][]
) =>
  zzzCalculatorWithEntries(
    squadEntries(
      members.map(([key, ...stats]): SquadMember => ({ key, stats }))
    )
  )

function compare(
  before: ReturnType<typeof squad>,
  after: ReturnType<typeof squad>,
  rotation: Rotation
) {
  const result = compareSquadRotation(before, after, rotation)
  if (result.status === 'unavailable')
    throw new Error(result.reasons.join(', '))
  // The listed rows and members both explain the whole difference.
  for (const parts of [result.rows, result.agents])
    expect(parts.reduce((sum, { change }) => sum + change, 0)).toBeCloseTo(
      result.damage.change,
      4
    )
  expect(result.before.damage + result.damage.change).toBeCloseTo(
    result.after.damage,
    4
  )
  return result
}

// Nine casts in https://assets.analytics.moe/runs/run_1793285730303_yqd51zn/combat-log.json
// Cost: https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1041.json#L1253
const ferventFire: RotationAction = {
  actor: 'Soldier11',
  durationMs: { ms: 866, min: 854, max: 868 },
  costs: { energy: 80 },
  events: (
    [
      [{ ms: 580, min: 577, max: 594 }, 0.125],
      [{ ms: 687, min: 672, max: 702 }, 0.25],
      [{ ms: 858, min: 842, max: 862 }, 0.125],
      [{ ms: 952, min: 937, max: 956 }, 0.125],
      [{ ms: 1048, min: 1045, max: 1077 }, 0.125],
      [{ ms: 1155, min: 1140, max: 1156 }, 0.25],
    ] as const
  ).map(([atMs, share]) =>
    hit('Soldier11', 'EXSpecialAttackFerventFire_0', atMs, undefined, share)
  ),
  timing: 'measured',
  source: 'combat log yqd51zn, casts from 14.5s to 157.2s',
}
/** A swap, an off-field hit, and a buff that ends just before the Stun starts */
const pilot: Rotation = {
  active: 'Lucy',
  resources: [
    {
      owner: 'Soldier11',
      key: 'energy',
      initial: 79,
      cap: 120,
      perSecond: 'enerRegen',
    },
  ],
  actions: {
    cheer: {
      actor: 'Lucy',
      durationMs: 1000,
      events: [
        {
          type: 'effect',
          atMs: 0,
          actor: 'Lucy',
          condition: 'cheerOn',
          value: 1,
          durationMs: 1900,
        },
        hit('Lucy', 'GuardBoarsSpinningSwing_0', 1500),
      ],
      timing: 'assumed',
    },
    ferventFire,
  },
  steps: [
    { action: 'cheer' },
    { swap: 'Soldier11' },
    { action: 'ferventFire' },
  ],
  durationMs: 3000,
  events: [{ type: 'stun', atMs: 1950, durationMs: 1000 }],
}

describe('Attack', () => {
  const members = (engine: WengineKey) =>
    squad(['Soldier11', ...wengine(engine)], ['Lucy'], ['Norma'])

  it('explains a W-Engine swap across a Stun and a buff that ends', () => {
    const result = compare(
      members('SteelCushion'),
      members('TheBrimstone'),
      pilot
    )
    expect(result.damage.change).not.toBe(0)
    expect(result.status).toBe(result.damage.change > 0 ? 'higher' : 'lower')
    const { ledger, agents, cutOff } = result.after
    expect(cutOff).toEqual([])
    const [boars, ...slashes] = ledger.filter((row) => row.hit)
    // Lucy left at 1000, and her boars still hit at 1500.
    expect(boars).toMatchObject({ active: 'Soldier11' })
    expect(boars.hit!.damage).toBe(
      agents.find((a) => a.owner === 'Lucy')!.damage
    )
    expect(
      slashes.map(({ effects, stunned }) => [effects.length, stunned])
    ).toEqual([
      [1, false],
      [1, false],
      [1, false],
      [0, true],
      [0, true],
      [0, true],
    ])
    // Only Soldier 11's one row changed, on Soldier 11.
    expect(result.rows).toHaveLength(1)
    expect(result.agents.filter((a) => a.change)).toMatchObject([
      { owner: 'Soldier11' },
    ])
    // Every range was tried at both ends, and then all together.
    expect(result.timing).toHaveLength(2 * (1 + result.before.ranges.length))
    expect(result.range.min).toBeLessThanOrEqual(result.damage.change)
    expect(result.range.max).toBeGreaterThanOrEqual(result.damage.change)
    expect(result.before.assumed).toEqual(['cheer'])
  })

  it('gives the same answer twice and the opposite one the other way round', () => {
    const [a, b] = [members('SteelCushion'), members('TheBrimstone')]
    const forward = compare(a, b, pilot)
    expect(compare(a, b, pilot)).toEqual(forward)
    const back = compare(b, a, pilot)
    expect(back.damage.change).toBeCloseTo(-forward.damage.change, 4)
    expect(compare(a, a, pilot)).toMatchObject({
      status: 'equal',
      damage: { change: 0 },
      rows: [],
      shifts: [],
    })
  })

  it('credits a support for the squad damage that their gear adds', () => {
    const { rows, agents } = compare(
      squad(['Soldier11'], ['Lucy'], ['Norma']),
      // Lucy's Cheer On! gives the squad part of Lucy's ATK.
      squad(['Soldier11'], ['Lucy', plus('atk', 500)], ['Norma']),
      pilot
    )
    expect(rows.map((r) => r.owner).sort()).toEqual(['Lucy', 'Soldier11'])
    for (const owner of ['Lucy', 'Soldier11'])
      expect(agents.find((a) => a.owner === owner)!.change).toBeGreaterThan(0)
  })

  it('stops at a step that a build cannot afford', () => {
    const twice: Rotation = {
      ...pilot,
      durationMs: 5000,
      steps: [...pilot.steps, { action: 'ferventFire' }],
    }
    const result = compareSquadRotation(
      members('SteelCushion'),
      squad(['Soldier11', plus('enerRegen', 100)], ['Lucy'], ['Norma']),
      twice
    )
    expect(result).toMatchObject({
      status: 'unavailable',
      reasons: ['before: Insufficient energy for Soldier11:ferventFire'],
      after: { status: 'complete' },
      before: { status: 'partial', failedStep: { index: 3, loop: 0 } },
    })
    expect(result.before.dps).toBeUndefined()
    expect(result.before.damage).toBeGreaterThan(0)
  })

  it('stops at a hit without a formula', () => {
    const missing = hit('Lucy', 'GuardBoarsMissing_0', 100)
    const result = replaySquadRotation(members('SteelCushion'), {
      ...pilot,
      actions: {
        ...pilot.actions,
        cheer: { ...pilot.actions['cheer'], events: [missing] },
      },
    })
    expect(result).toMatchObject({
      status: 'partial',
      damage: 0,
      failedStep: { index: 0 },
      failure: { reason: 'Unknown damage formula: GuardBoarsMissing_0' },
    })
  })
})

it('calls a trade unclear when an uncertain hit decides it', () => {
  // The buff lasts 1000 ms and the hit lands somewhere around its end.
  const rotation: Rotation = {
    active: 'Lucy',
    durationMs: 2000,
    actions: {
      cheer: {
        actor: 'Lucy',
        durationMs: 0,
        events: [
          {
            type: 'effect',
            atMs: 0,
            actor: 'Lucy',
            condition: 'cheerOn',
            value: 1,
            durationMs: 1000,
          },
        ],
        timing: 'assumed',
      },
      slash: {
        actor: 'Soldier11',
        durationMs: 1000,
        events: [
          hit('Soldier11', 'EXSpecialAttackFerventFire_0', {
            ms: 990,
            min: 950,
            max: 1010,
          }),
        ],
        timing: 'assumed',
      },
    },
    steps: [{ action: 'cheer' }, { swap: 'Soldier11' }, { action: 'slash' }],
  }
  // One build buffs Soldier 11 through Lucy, the other one directly.
  const result = compare(
    squad(['Soldier11', plus('atk', 20)], ['Lucy']),
    squad(['Soldier11'], ['Lucy', plus('atk', 1000)]),
    rotation
  )
  expect(result.damage.change).toBeGreaterThan(0)
  expect(result.status).toBe('unclear')
  expect(result.range.min).toBeLessThan(0)
})

it('compares Anomaly and Disorder damage and warns about faster buildup', () => {
  const rotation: Rotation = {
    active: 'Piper',
    durationMs: 3000,
    actions: {
      spin: {
        actor: 'Piper',
        durationMs: 1000,
        events: [hit('Piper', 'EXSpecialAttackReallyHeavy_0', 500)],
        timing: 'assumed',
      },
    },
    steps: [{ action: 'spin' }, { swap: 'Burnice' }],
    // Triggers are supplied. The replay doesn't track the enemy's buildup.
    events: [
      hit('Piper', 'anomalyDmgInst', 500, 'anomalyDmg'),
      hit('Burnice', 'core_afterburn_dmg', 1500),
      {
        ...hit('Piper', 'disorderDmgInst_physical', 2000, 'anomalyDmg'),
        trigger: 'Burnice',
      },
    ],
  }
  const bare = squad(['Piper'], ['Burnice'], ['Lucy'])
  const { rows, status, agents, after } = compare(
    bare,
    squad(['Piper', plus('anomProf', 92)], ['Burnice'], ['Lucy']),
    rotation
  )
  expect(status).toBe('higher')
  expect(rows.map((r) => r.formula.name).sort()).toEqual([
    'anomalyDmgInst',
    'disorderDmgInst_physical',
  ])
  // Burnice triggered the Disorder, which stays Piper's.
  expect(agents.find((a) => a.owner === 'Burnice')!.change).toBe(0)
  expect(after.cutOff).toEqual([])
  const { shifts } = compare(
    bare,
    squad(['Piper', ownBuff.initial.anomMas.add(100)], ['Burnice'], ['Lucy']),
    rotation
  )
  expect(shifts).toMatchObject([{ kind: 'buildup', attribute: 'physical' }])
  expect(shifts[0].change).toBeGreaterThan(0)
})

it('compares Sheer DMG of a Rupture squad through Max HP', () => {
  // https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1441.json#L1344
  const rotation: Rotation = {
    active: 'Manato',
    resources: [{ owner: 'Manato', key: 'adrenaline', initial: 80, cap: 120 }],
    actions: {
      fall: {
        actor: 'Manato',
        durationMs: 1000,
        costs: { adrenaline: 80 },
        events: [
          hit('Manato', 'EXSpecialAttackReturnToAshesFall_0', 500, 'sheerDmg'),
        ],
        timing: 'assumed',
      },
    },
    steps: [{ action: 'fall' }],
  }
  const members = (hp: number) =>
    squad(['Manato', plus('hp', hp)], ['Lucy'], ['Rina'])
  const { status, rows, after } = compare(members(0), members(2000), rotation)
  expect(status).toBe('higher')
  expect(rows).toMatchObject([{ owner: 'Manato', attribute: 'fire' }])
  expect(after.balances[0]).toMatchObject({ spent: 80, current: 0 })
  expect(
    replaySquadRotation(members(0), { ...rotation, loops: 2 }).failure?.reason
  ).toContain('Insufficient adrenaline')
})

it('compares Sharp DMG of an Armorer squad with their Sharpness', () => {
  // https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1601.json#L1376
  const rotation: Rotation = {
    active: 'Sunbringer',
    resources: [
      { owner: 'Sunbringer', key: 'sharpness', initial: 60, cap: 90 },
    ],
    actions: {
      dawnrise: {
        actor: 'Sunbringer',
        durationMs: 1000,
        costs: { sharpness: 30 },
        events: [
          hit(
            'Sunbringer',
            'EXSpecialAttackNightburnDawnrise_0',
            500,
            'sharpDmg'
          ),
        ],
        timing: 'assumed',
      },
    },
    steps: [{ action: 'dawnrise' }],
    loops: 2,
  }
  const members = (def: number) =>
    squad(
      ['Sunbringer', ownBuff.initial.def.add(def), plus('atk', def)],
      ['Norma'],
      ['Rina']
    )
  const { status, rows, after } = compare(members(0), members(500), rotation)
  expect(status).toBe('higher')
  expect(rows).toHaveLength(1)
  expect(after.breakdown[0].count).toBe(2)
  expect(after.balances[0].current).toBe(0)
  expect(
    replaySquadRotation(members(0), { ...rotation, loops: 3 }).failedStep
  ).toEqual({ index: 0, loop: 2, atMs: 2000 })
})

it('repeats a part of the damage as Emberburst, with the gear of each build', () => {
  const name = 'UltimateThisWishShallReshapeTheWorld_0'
  const rotation: Rotation = {
    active: 'Sunbringer',
    durationMs: 10000,
    timeEffects: true,
    enemy: {
      daze: 1e9,
      stunMs: 5000,
      buildup: { physical: [1e9], wind: [1e9], other: [1e9] },
      chainAttacks: 1,
      attackEveryMs: 20000,
      parryEveryMs: 20000,
    },
    actions: {},
    steps: [],
    events: [hit('Sunbringer', name, 1000, 'sharpDmg')],
  }
  const members = (def: number) =>
    squad(['Sunbringer', ownBuff.initial.def.add(def)], ['Norma'], ['Rina'])
  const bursts = [0, 500].map((def) => {
    const result = replaySquadRotation(members(def), rotation)
    expect(result).toMatchObject({ settled: true })
    expect(result.untimed?.map((c) => c.condition)).not.toContain(
      'maimInstances'
    )
    const [ultimate, emberburst] = result.ledger.filter((r) => r.hit)
    expect(emberburst.event).toMatchObject({
      atMs: 3030,
      formula: { name: 'core_emberburst' },
    })
    expect(emberburst.hit!.damage).toBeCloseTo(0.6 * ultimate.hit!.damage)
    expect(result.damage).toBeCloseTo(1.6 * ultimate.hit!.damage)
    return emberburst.hit!.damage
  })
  expect(bursts[1]).toBeGreaterThan(bursts[0])
})

it('times gear of the squad and lists the settings it leaves alone', () => {
  const engine = wengine('KaboomTheCannon', 5)
  const calc = squad(['Soldier11'], ['Lucy', ...engine])
  const rotation: Rotation = {
    active: 'Soldier11',
    durationMs: 1000,
    actions: {},
    steps: [],
    events: [
      hit('Soldier11', 'EXSpecialAttackFerventFire_0', 0),
      {
        type: 'effect',
        atMs: 100,
        actor: 'Lucy',
        sheet: 'KaboomTheCannon',
        condition: 'allyHitsEnemy',
        value: 4,
        durationMs: 200,
      },
      hit('Soldier11', 'EXSpecialAttackFerventFire_0', 200),
      hit('Soldier11', 'EXSpecialAttackFerventFire_0', 300),
    ],
  }
  const { ledger, uptime, held } = replaySquadRotation(calc, rotation)
  const [first, during, last] = ledger.flatMap((r) => r.hit?.damage ?? [])
  expect(during).toBeGreaterThan(first)
  expect(last).toBe(first)
  expect(uptime).toEqual([
    {
      actor: 'Lucy',
      sheet: 'KaboomTheCannon',
      condition: 'allyHitsEnemy',
      activeMs: 200,
    },
  ])
  expect(held).toEqual([])
  const saved = zzzCalculatorWithEntries(
    squadEntries([{ key: 'Soldier11' }, { key: 'Lucy', conds: { cheerOn: 1 } }])
  )
  expect(replaySquadRotation(saved, { ...rotation, events: [] }).held).toEqual([
    { src: 'Lucy', sheet: 'Lucy', condition: 'cheerOn', value: 1 },
  ])
  // Another member's kit can't be timed as if it were gear.
  const [, effect] = rotation.events!
  const wrong = { ...effect, sheet: 'Soldier11' } as typeof effect
  expect(
    replaySquadRotation(calc, { ...rotation, events: [wrong] }).failure?.reason
  ).toContain("Only Anomalies and the actor's kit")
})

it('refuses to compare two different squads', () => {
  expect(() =>
    compareSquadRotation(squad(['Lucy']), squad(['Norma']), pilot)
  ).toThrow('same squad')
})

it('lengthens Windswept with Roxy and times it on the enemy', async () => {
  await loadFormulaSheets(['Roxy', 'Velina', 'Soldier11'], [])
  const squadOf = (...keys: CharacterKey[]) =>
    squadReplayer(
      squadEntries(keys.map((key) => ({ key }))),
      zzzCalculatorWithEntries
    )
  expect(squadOf('Velina', 'Lucy').anomalies().lasts('wind', 'Velina')).toBe(
    30000
  )
  // Her Additional Ability needs an Attack Agent or the like.
  expect(squadOf('Roxy', 'Soldier11').anomalies().lasts('wind', 'Roxy')).toBe(
    50000
  )
  const timed = (...keys: CharacterKey[]) =>
    squadOf(...keys)
      .conditions()
      .flatMap((c) => (c.sheet === 'anomaly' ? [c.condition] : []))
  expect(timed('Roxy', 'Velina')).toEqual([
    'windswept',
    'contaminatedAttribute',
  ])
  expect(timed('Lucy', 'Soldier11')).toEqual([])
})

it("gives the enemy's effects the Mindscape of the member who owns them", async () => {
  await loadFormulaSheets(['Roxy', 'Lucy'], [])
  const owned = squadReplayer(
    squadEntries([{ key: 'Roxy', mindscape: 6 }, { key: 'Lucy' }]),
    zzzCalculatorWithEntries
  ).conditions()
  const levels = (key: CharacterKey) =>
    new Set(owned.flatMap((c) => (c.actor === key ? [c.mindscape] : [])))
  expect(owned.some((c) => c.sheet === 'anomaly')).toBe(true)
  // The timeline keeps one level per member, so a 0 here would hide Mindscapes.
  expect(levels('Roxy')).toEqual(new Set([6]))
  expect(levels('Lucy')).toEqual(new Set([0]))
})
