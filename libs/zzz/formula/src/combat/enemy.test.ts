import type { AttributeKey, CharacterKey } from '@zenless-companion/zzz/consts'
import {
  dazeLevels,
  type Enemy,
  enemyEvents,
  recordedEnemy,
  type SquadAnomalies,
  trackEnemy,
} from './enemy'
import type { KitReward } from './kitResources'
import { kitReactions } from './reactions'
import type { CombatEvent, HitResult } from './replay'

const enemy: Enemy = {
  daze: 100,
  stunMs: 5000,
  buildup: { physical: [400, 800], wind: [150, 270, 300], other: [300, 600] },
  chainAttacks: 3,
  attackEveryMs: 20000,
  parryEveryMs: 20000,
}
/** Hits with buildup are heavy, so that a full bar doesn't have to wait. */
const hit = (
  atMs: number,
  owner: CharacterKey,
  result: Partial<HitResult>
): { event: CombatEvent & { type: 'hit' }; hit: HitResult } => ({
  event: {
    type: 'hit',
    atMs,
    owner,
    formula: { sheet: owner, name: 'row', dim: 'standardDmg' },
    ...(result.buildup && { heavy: true as const }),
  },
  hit: { damage: 1, ...result },
})
const heavy = (atMs: number, owner: CharacterKey, name: string) => {
  const { event, hit: result } = hit(atMs, owner, {})
  const formula = { ...event.formula, name }
  return { event: { ...event, formula, heavy: true as const }, hit: result }
}
/** A squad whose members have all of their kits' damage */
const squad = (...keys: CharacterKey[]): SquadAnomalies => ({
  mindscapes: new Map(keys.map((key) => [key, 0])),
  lasts: (gauge) => (gauge === 'wind' ? 50000 : 10000),
  deals: () => true,
  reactions: keys.flatMap((actor) =>
    (kitReactions[actor] ?? [])
      .filter(({ mindscape = 0 }) => !mindscape)
      .map((reaction) => ({ actor, reaction }))
  ),
})
/** Buildup as in game. The formulas count in hundreds */
const builds = (attribute: string, buildup: number) => ({
  attribute,
  buildup: buildup / 100,
})
const seen = (events: ReturnType<typeof enemyEvents>) =>
  events.map((e) =>
    [e.atMs, e.type, e.type === 'hit' ? `${e.owner} ${e.formula.name}` : '']
      .filter(Boolean)
      .join(' ')
  )

it('stuns when the Daze is full, and collects none during a Stun', () => {
  const daze = (atMs: number) => hit(atMs, 'Lucy', { daze: 60 })
  expect(
    seen(enemyEvents([0, 1000, 2000, 5000, 7000, 8000].map(daze), enemy))
  ).toEqual(['1001 stun', '8001 stun'])
})

it('follows the Daze up to each Stun', () => {
  const daze = (atMs: number) => hit(atMs, 'Lucy', { daze: 60 })
  const ledger = [0, 1000, 2000, 5000, 7000, 8000].map(daze)
  expect(dazeLevels(ledger, enemy)).toEqual([
    { atMs: 0, value: 0.6 },
    { atMs: 1000, value: 1 },
    { atMs: 1001, value: 0 },
    { atMs: 7000, value: 0.6 },
    { atMs: 8000, value: 1 },
    { atMs: 8001, value: 0 },
  ])
  const always = { ...enemy, daze: Number.POSITIVE_INFINITY }
  expect(dazeLevels(ledger, always)).toEqual([])
})

it('adds the Daze of a Disorder, which can Stun', () => {
  const disorder = hit(1000, 'Lucy', { daze: 40 })
  const formula = {
    sheet: 'Lucy',
    name: 'disorderDmgInst_fire',
    dim: 'anomalyDmg',
  } as const
  const event = { ...disorder.event, formula, creditTo: 'Piper' } as const
  const ledger = [hit(0, 'Lucy', { daze: 60 }), { ...disorder, event }]
  expect(
    enemyEvents(ledger, enemy, new Set(['Lucy:decibels', 'Piper:decibels']))
  ).toMatchObject([
    { type: 'stun', atMs: 1001 },
    { type: 'gain', owner: 'Piper', amount: 20 },
  ])
})

it('gives an Anomaly to its main builder and raises the next threshold', () => {
  const ledger = [
    hit(0, 'Piper', builds('physical', 100)),
    hit(1000, 'Jane', builds('physical', 300)),
    // 400 is not enough for the second one.
    hit(2000, 'Jane', builds('physical', 400)),
    hit(3000, 'Jane', builds('physical', 400)),
  ]
  expect(seen(enemyEvents(ledger, enemy))).toEqual([
    '1001 anomaly',
    '1001 hit Jane anomalyDmgInst',
    '3001 anomaly',
    '3001 hit Jane anomalyDmgInst',
  ])
})

it('keeps the strength of the buildup, mixed by amount', () => {
  const built = (atMs: number, amount: number, strength: number[]) =>
    hit(atMs, atMs ? 'Jane' : 'Piper', {
      ...builds('physical', amount),
      strength,
    })
  const [assault] = enemyEvents(
    [built(0, 100, [1000, 2]), built(1000, 300, [3000, 4])],
    enemy
  ).filter((e) => e.type === 'hit')
  expect(assault).toMatchObject({
    owner: 'Jane',
    built: { by: 'Jane', strength: [2500, 3.5] },
  })
})

it('waits for a heavy attack of the attribute once the bar is full', () => {
  const anomalies = (...ledger: ReturnType<typeof hit>[]) =>
    enemyEvents(ledger, enemy).flatMap((e) =>
      e.type === 'anomaly' ? [e.atMs] : []
    )
  const light = (atMs: number, buildup: number, name = 'row') => {
    const { event, hit: result } = hit(atMs, 'Lucy', builds('fire', buildup))
    const formula = { ...event.formula, name }
    return { event: { ...event, formula, heavy: undefined }, hit: result }
  }
  const other = hit(100, 'Piper', builds('physical', 1))
  const next = hit(500, 'Lucy', builds('fire', 1))
  expect(anomalies(light(0, 300), other, next)).toEqual([501])
  // What comes in between doesn't count for the next one.
  expect(
    anomalies(
      light(0, 300),
      light(100, 599),
      next,
      hit(600, 'Lucy', builds('fire', 599))
    )
  ).toEqual([501])
  // It waits however long that takes.
  const later = hit(60000, 'Lucy', builds('fire', 1))
  expect(anomalies(light(0, 300), light(1000, 1), later)).toEqual([60001])
  // Burnice's Afterburn
  expect(anomalies(light(0, 300, 'core_afterburn_dmg'))).toEqual([1])
})

it('builds nothing up in another attribute than that of the Agent', () => {
  const { event, hit: result } = hit(0, 'Nicole', builds('physical', 600))
  const ofNicole = enemyEvents([{ event, hit: result }], enemy)
  expect(ofNicole.filter((e) => e.type === 'anomaly')).toEqual([])
})

it('lets few attacks inflict Anomalies off the field', () => {
  const anomalies = (
    name: string,
    active: CharacterKey,
    { owner, attribute }: { owner: CharacterKey; attribute: AttributeKey } = {
      owner: 'Phoenix',
      attribute: 'fire',
    }
  ) => {
    const { event, hit: result } = hit(0, owner, builds(attribute, 300))
    const formula = { ...event.formula, name }
    return enemyEvents(
      [{ event: { ...event, formula }, hit: result, active }],
      enemy
    ).filter((e) => e.type === 'anomaly').length
  }
  expect(anomalies('BasicAttackSeverLife_3', 'Phoenix')).toBe(1)
  expect(anomalies('BasicAttackSeverLife_3', 'Lucy')).toBe(0)
  expect(anomalies('BasicAttackPurifyingFlame_0', 'Lucy')).toBe(1)
  const roxy = { owner: 'Roxy', attribute: 'wind' } as const
  expect(anomalies('row', 'Lucy', roxy)).toBe(1)
})

it('inflicts nothing for 3s after a Disorder, except Windswept', () => {
  const ledger = [
    hit(0, 'Lucy', builds('fire', 300)),
    hit(1000, 'Piper', builds('physical', 400)),
    hit(2000, 'Grace', builds('electric', 300)),
    hit(3000, 'Velina', builds('wind', 150)),
    hit(3900, 'Grace', builds('electric', 1)),
    hit(4100, 'Grace', builds('electric', 1)),
  ]
  expect(
    enemyEvents(ledger, enemy).flatMap((e) =>
      e.type === 'anomaly' ? [`${e.atMs} ${e.attribute}`] : []
    )
  ).toEqual(['1 fire', '1001 physical', '3001 wind', '4101 electric'])
})

it('deals 7.5% more Daze during an Assault', () => {
  const ledger = [
    hit(0, 'Piper', builds('physical', 400)),
    hit(1000, 'Lucy', { daze: 94 }),
  ]
  const stuns = (all: typeof ledger) =>
    enemyEvents(all, enemy).filter((e) => e.type === 'stun').length
  expect(stuns(ledger)).toBe(1)
  expect(stuns(ledger.slice(1))).toBe(0)
})

it('adds what the Bangboo does by itself', () => {
  // Fire Buildup of 165 and Daze of 229 after 14.4 seconds
  const withJake: Enemy = {
    ...enemy,
    daze: 300,
    buildup: { ...enemy.buildup, other: [200] },
    bangboo: 'UltraJake',
  }
  const fire = (atMs: number, buildup: number, daze = 0) =>
    hit(atMs, 'Lucy', { ...builds('fire', buildup), daze })
  const ledger = [fire(0, 40, 71), fire(14000, 0.1), fire(15000, 0.1)]
  const types = (against: Enemy) =>
    enemyEvents(ledger, against, new Set(['Lucy:decibels'])).map((e) => e.type)
  expect(types({ ...withJake, bangboo: undefined })).toEqual([])
  // Nobody gains Decibels for this Stun. The Anomaly is Lucy's.
  const events = enemyEvents(ledger, withJake, new Set(['Lucy:decibels']))
  expect(events.filter((e) => e.type === 'stun')).toMatchObject([
    { atMs: 15001 },
  ])
  expect(events.filter((e) => e.type === 'anomaly')).toMatchObject([
    { atMs: 15001 },
  ])
  expect(events.find((e) => e.type === 'hit')).toMatchObject({ owner: 'Lucy' })
})

it('fills a bar of its own for the Agents who have one', () => {
  const ledger = [
    hit(0, 'Yixuan', builds('ether', 200)),
    hit(1000, 'Vivian', builds('ether', 200)),
    hit(2000, 'Yixuan', builds('ether', 100)),
    hit(3000, 'Vivian', builds('ether', 100)),
  ]
  expect(
    seen(enemyEvents(ledger, enemy)).filter((e) => !/anomalyDmg/.test(e))
  ).toEqual([
    '2001 anomaly',
    '3001 hit Yixuan disorderDmgInst_ether',
    '3001 anomaly',
  ])
})

it('needs less buildup for the first Windswepts', () => {
  const ledger = Array.from({ length: 10 }, (_, i) =>
    hit(1000 * i, 'Velina', builds('wind', 100))
  )
  expect(
    enemyEvents(ledger, enemy).flatMap((e) =>
      e.type === 'anomaly' ? [e.atMs] : []
    )
  ).toEqual([1001, 4001, 7001])
})

it('follows the game table for the boss of the recorded fights', () => {
  const { physical, wind, other } = recordedEnemy.buildup
  expect(wind.slice(0, 4)).toEqual([1875, 3375, 3901.25, 3978.75])
  expect([physical[0], other[0], other.at(-1)]).toEqual([4500, 3750, 4476.25])
})

it('burns until a Disorder, which its owner deals', () => {
  const events = enemyEvents(
    [
      hit(0, 'Lucy', builds('fire', 300)),
      hit(2200, 'Piper', builds('physical', 400)),
    ],
    enemy
  )
  expect(seen(events).filter((e) => e.includes('Lucy'))).toEqual([
    ...[1, 501, 1001, 1501, 2001].map((t) => `${t} hit Lucy anomalyDmgInst`),
    '2201 hit Lucy disorderDmgInst_fire',
  ])
  // It counts for the member who built the new Anomaly up.
  expect(events.filter((e) => e.type === 'hit' && e.creditTo)).toMatchObject([
    { owner: 'Lucy', creditTo: 'Piper' },
  ])
  // Burn counts the time in half seconds.
  expect(events.find((e) => e.type === 'hit' && e.elapsedMs)).toMatchObject({
    elapsedMs: 2500,
  })
})

it('ticks Shock at once, then once a second at most for heavy attacks', () => {
  const ledger = [
    hit(0, 'Grace', builds('electric', 300)),
    ...[500, 1200, 4000, 11000].map((t) => heavy(t, 'Lucy', 'row')),
    hit(6000, 'Lucy', {}),
  ].sort((a, b) => a.event.atMs - b.event.atMs)
  expect(seen(enemyEvents(ledger, enemy))).toEqual([
    '1 anomaly',
    '1 hit Grace anomalyDmgInst',
    '1201 hit Grace anomalyDmgInst',
    '4001 hit Grace anomalyDmgInst',
  ])
})

it('ticks Corruption for any attack', () => {
  const ledger = [
    hit(0, 'Vivian', builds('ether', 300)),
    ...[500, 1200, 1500].map((t) => hit(t, 'Lucy', {})),
  ]
  expect(seen(enemyEvents(ledger, enemy))).toEqual([
    '1 anomaly',
    '501 hit Vivian anomalyDmgInst',
    '1501 hit Vivian anomalyDmgInst',
  ])
})

it("stops Corruption during some of Remielle's attacks, but not Shock", () => {
  const ticks = (attribute: string, builder: CharacterKey) =>
    enemyEvents(
      [
        hit(0, builder, builds(attribute, 300)),
        heavy(1500, 'Remielle', 'AssistFlowerFeatherDance_0'),
        heavy(3000, 'Lucy', 'row'),
        heavy(4000, 'Remielle', 'BasicAttackFleetingGrace_0'),
        heavy(4200, 'Lucy', 'row'),
        heavy(4400, 'Lucy', 'row'),
      ],
      enemy
    ).flatMap((e) => (e.type === 'hit' && Number(e.atMs) > 1 ? [e.atMs] : []))
  expect(ticks('ether', 'Vivian')).toEqual([4401])
  expect(ticks('electric', 'Grace')).toEqual([1501, 3001, 4001])
})

it('gives Decibels to whoever causes something, and half to the others', () => {
  const tracker = trackEnemy(enemy, new Set(['Lucy:decibels']))
  const { event, hit: result } = hit(0, 'Lucy', {
    daze: 100,
    ...builds('fire', 300),
  })
  expect(
    tracker.hit(event, result).filter((e) => e.type === 'gain')
  ).toMatchObject([
    { owner: 'Lucy', key: 'decibels', amount: 20, teammates: 0.5 },
    { owner: 'Lucy', key: 'decibels', amount: 170, teammates: 0.5 },
  ])
})

it('rewards kits for Anomalies and Disorder', () => {
  const kitRewards: KitReward[] = [
    { for: ['disorder'], resource: 'any', amount: 30 },
    { for: ['physical'], resource: 'own', amount: 10, own: true },
    { for: ['anomaly'], resource: 'slow', amount: 6, everyMs: 12000 },
    { for: ['anomaly'], resource: 'untracked', amount: 1 },
  ]
  const rewards = kitRewards.map((reward) => ({
    owner: 'Alice' as const,
    reward,
  }))
  const gains = (by: CharacterKey) => {
    const tracker = trackEnemy(
      enemy,
      new Set(['Alice:any', 'Alice:own', 'Alice:slow']),
      { ...squad('Alice', 'Jane', 'Lucy'), rewards }
    )
    return [
      hit(0, 'Lucy', builds('fire', 300)),
      hit(4000, by, builds('physical', 400)),
    ].map(({ event, hit: result }) =>
      tracker
        .hit(event, result)
        .flatMap((e) => (e.type === 'gain' ? [[e.key, e.amount]] : []))
    )
  }
  const slow = ['slow', 6]
  expect(gains('Alice')).toEqual([
    [slow],
    expect.arrayContaining([
      ['any', 30],
      ['own', 10],
    ]),
  ])
  expect(gains('Alice')[1]).toHaveLength(2)
  expect(gains('Jane')).toEqual([[slow], [['any', 30]]])
})

it('keeps Windswept while Vortex takes the other Anomaly away', () => {
  const lasting = (
    ledger: Parameters<typeof enemyEvents>[0],
    squad?: SquadAnomalies
  ) =>
    enemyEvents(ledger, enemy, undefined, squad).flatMap((e) =>
      e.type === 'anomaly' ? [`${e.attribute} ${e.durationMs}`] : []
    )
  const ledger = [
    hit(0, 'Velina', builds('wind', 150)),
    hit(1000, 'Lucy', builds('fire', 300)),
    hit(2000, 'Piper', builds('physical', 400)),
  ]
  expect(lasting(ledger)).toEqual(['wind 30000', 'fire 1', 'physical 1'])
  expect(lasting(ledger, squad('Velina'))[0]).toBe('wind 50000')
  // No Burn is left to tick or to Disorder.
  expect(seen(enemyEvents(ledger, enemy)).join()).not.toMatch(
    /Lucy anomaly|disorder/
  )
})

it('deals Vortex with the stats of the other Anomaly, for Velina', () => {
  const vortices = [
    hit(0, 'Velina', builds('wind', 150)),
    // The first two give Windbite, once every 3s. The third spends it.
    hit(1000, 'Lucy', builds('fire', 300)),
    hit(5000, 'Lucy', builds('fire', 600)),
    hit(9000, 'Lucy', builds('fire', 600)),
  ]
  const all = enemyEvents(vortices, enemy, undefined, squad('Velina', 'Lucy'))
  const found = all.flatMap((e) =>
    e.type === 'hit' && e.formula.name.startsWith('vortex') ? [e] : []
  )
  expect(found).toHaveLength(3)
  expect(found[0]).toMatchObject({
    owner: 'Lucy',
    creditTo: 'Velina',
    formula: { name: 'vortexDmgInst_fire' },
    elapsedMs: 0,
  })
  expect(
    found.map((e) => e.settings?.some((s) => s.condition === 'spendWindbite'))
  ).toEqual([false, false, true])
  // Windswept second: the Vortex counts how long the other had lasted.
  const late = enemyEvents(
    [
      hit(0, 'Lucy', builds('fire', 300)),
      hit(2000, 'Velina', builds('wind', 150)),
    ],
    enemy,
    undefined,
    squad('Velina', 'Lucy')
  )
  expect(late).toContainEqual(
    expect.objectContaining({ owner: 'Lucy', elapsedMs: 2000 })
  )
})

const reacting = (
  ledger: Parameters<typeof enemyEvents>[0],
  ...keys: CharacterKey[]
) =>
  enemyEvents(ledger, enemy, undefined, squad(...keys)).flatMap((e) =>
    e.type === 'hit' && e.formula.name !== 'anomalyDmgInst' ? [e] : []
  )

it('triggers Abloom with the finishing hit while there is an Anomaly', () => {
  const attack = 'UltimateGlaciatingImpalement_0'
  const ledger = [
    heavy(0, 'Promeia', attack),
    hit(1000, 'Lucy', builds('fire', 100)),
    hit(1100, 'Burnice', builds('fire', 200)),
    heavy(2000, 'Promeia', attack),
    heavy(12000, 'Promeia', attack),
  ]
  const light = {
    ...ledger[3],
    event: { ...ledger[3].event, heavy: undefined },
  }
  const ablooms = reacting(ledger, 'Promeia')
  expect(ablooms).toMatchObject([
    { atMs: 2001, owner: 'Burnice', creditTo: 'Promeia' },
  ])
  expect(ablooms).toHaveLength(1)
  expect(reacting([...ledger.slice(0, 3), light], 'Promeia')).toEqual([])
})

it('counts whole uses of attacks that are recorded as steady hits', () => {
  const steady = (atMs: number, share: number) => {
    const { event, hit: result } = hit(atMs, 'Promeia', {})
    const name = 'EXSpecialAttackExecutionMercilessJudgment_0'
    const formula = { ...event.formula, name }
    return { event: { ...event, formula, share }, hit: result }
  }
  const ledger = [
    hit(0, 'Burnice', builds('fire', 300)),
    ...[1000, 2000, 3000, 4000, 5000].map((t) => steady(t, 0.33333)),
  ]
  expect(reacting(ledger, 'Promeia').map((e) => e.atMs)).toEqual([
    // The Core Passive and Mindscape 6
    3001, 3001,
  ])
})

it('triggers one Abloom with the first of the five hits of a Featherbloom', () => {
  const bloom = (atMs: number) => {
    const { event, hit: result } = heavy(
      atMs,
      'Vivian',
      'BasicAttackFeatherbloom_0'
    )
    return { event: { ...event, share: 0.2 }, hit: result }
  }
  const ledger = [
    hit(0, 'Burnice', builds('fire', 300)),
    ...[1000, 1140, 1295, 1450, 1595, 2000, 2140].map(bloom),
  ]
  expect(reacting(ledger, 'Vivian').map((e) => e.atMs)).toEqual([1001, 2001])
})

it('reacts to the Anomaly that the same hit inflicts', () => {
  const { event, hit: result } = hit(0, 'NangongYu', builds('ether', 300))
  const name = 'EXSpecialAttackTheUnbearableWeightOfLove_0'
  const formula = { ...event.formula, name }
  const ledger = [
    hit(0, 'Lucy', { daze: 100 }),
    { event: { ...event, atMs: 100, formula }, hit: result },
  ]
  expect(reacting(ledger, 'NangongYu')[0]).toMatchObject({
    atMs: 101,
    formula: { name: 'polarityDisorder_dmg' },
    elapsedMs: 0,
  })
})

it("turns Physical into a Disorder with Alice's Polarity Assault", () => {
  const ledger = [
    hit(0, 'Alice', builds('physical', 400)),
    ...[3000, 3100].map((t) => {
      const { event, hit: result } = hit(t, 'Alice', {})
      const formula = { ...event.formula, name: 'BasicAttackStarshineWaltz_2' }
      return { event: { ...event, formula, share: 0.5 }, hit: result }
    }),
  ]
  expect(seen(enemyEvents(ledger, enemy, undefined, squad('Alice')))).toEqual([
    '1 anomaly',
    '1 hit Alice anomalyDmgInst',
    '3101 hit Alice disorderDmgInst_physical',
    '3101 anomaly',
    '3101 hit Alice anomalyDmgInst',
  ])
})

it('stores up to three Voidflares and spends them with some attacks only', () => {
  const flaresAfter = (anomalies: number) =>
    reacting(
      [
        // Four seconds apart, since no Anomaly follows a Disorder at once
        ...Array.from({ length: anomalies }, (_, i) =>
          hit(4000 * i, i % 2 ? 'Piper' : 'Lucy', {
            ...(i % 2 ? builds('physical', 800) : builds('fire', 600)),
          })
        ),
        heavy(20000, 'Remielle', 'UltimateDazzlingCurtainCall_0'),
        heavy(21000, 'Remielle', 'BasicAttackRainbowsEnd_0'),
        heavy(22000, 'Remielle', 'BasicAttackRainbowsEnd_0'),
      ],
      'Remielle'
    ).filter((e) => e.formula.name.includes('luminize'))
  const flares = flaresAfter(4)
  expect(flares.map((e) => e.atMs)).toEqual([
    20001, 20001, 20001, 21001, 21001, 21001,
  ])
  expect(flares[0].owner).toBe('Remielle')
  // It doesn't wait for three.
  expect(flaresAfter(1).map((e) => e.atMs)).toEqual([20001, 21001])
})

// Mindscapes 1 and 4: https://assets.analytics.moe/runs/run_1797375809967_socfzhu
it.each([
  [0, [0, 0, 0]],
  [1, [3, 0, 0]],
  [4, [3, 3, 0]],
])(
  'starts Remielle at Mindscape %i with special Voidflares',
  (mindscape, counts) => {
    const flaresOf = (hits: Parameters<typeof enemyEvents>[0]) =>
      enemyEvents(hits, enemy, undefined, {
        ...squad('Remielle'),
        mindscapes: new Map([['Remielle', mindscape]]),
      }).flatMap((e) =>
        e.type === 'hit' && e.formula.name.includes('uminize')
          ? [`${e.atMs} ${e.formula.name}`]
          : []
      )
    const dances = [2000, 4000, 6000].map((t) =>
      heavy(t, 'Remielle', 'BasicAttackFleetingGrace_0')
    )
    const name = 'basic_fleetingGrace_specialLuminize_dmg'
    expect(flaresOf(dances)).toEqual(
      counts.flatMap((count, i) =>
        Array.from({ length: count }, () => `${2001 + 2000 * i} ${name}`)
      )
    )
    // Phase Flow takes what is left.
    expect(
      flaresOf([dances[0], hit(3000, 'Lucy', {}), ...dances.slice(1)])
    ).toHaveLength(counts[0])
  }
)

it('clears Vibrato at four stacks or after the Stun', () => {
  const push = 'EXSpecialAttackTheUnbearableWeightOfLove_0'
  const ledger = [
    hit(0, 'NangongYu', { daze: 100 }),
    // An Anomaly gives a stack, and so does each of the two Disorders.
    hit(1000, 'NangongYu', builds('ether', 300)),
    ...[2000, 3000, 4000].map((t) => heavy(t, 'NangongYu', push)),
    hit(6000, 'NangongYu', {}),
  ]
  const found = reacting(ledger, 'NangongYu').map(
    (e) => `${e.atMs} ${e.formula.name} ${e.settings?.at(-1)?.value}`
  )
  expect(found).toEqual([
    '2001 polarityDisorder_dmg 1511',
    '3001 polarityDisorder_dmg 1511',
    '6001 vibratoAbloomDmg 3',
  ])
})

it('collects Vibrato: Modified before a Stun from Mindscape 6 on', () => {
  const ledger = [
    hit(0, 'Lucy', builds('fire', 300)),
    heavy(1000, 'NangongYu', 'UltimateMeteorShower_0'),
    hit(2000, 'Lucy', { daze: 100 }),
  ]
  const abloom = (mindscape: number) =>
    enemyEvents(ledger, enemy, undefined, {
      ...squad('NangongYu'),
      mindscapes: new Map([['NangongYu', mindscape]]),
      reactions: kitReactions
        .NangongYu!.filter((r) => (r.mindscape ?? 0) <= mindscape)
        .map((reaction) => ({ actor: 'NangongYu', reaction })),
    }).flatMap((e) =>
      e.type === 'hit' && /vibrato/i.test(e.formula.name) ? [e.atMs] : []
    )
  expect(abloom(5)).toEqual([])
  expect(abloom(6)).toEqual([2001])
})

const bomb = (atMs: number) =>
  heavy(atMs, 'Yuzuha', 'EXSpecialAttackCavityAlert_0')
const sparkles = (atMs: number, buildup: number) => {
  const { event } = heavy(atMs, 'Yuzuha', 'BasicAttackSugarburstSparkles_0')
  return { event, hit: { damage: 1, ...builds('physical', buildup) } }
}

it('gives Sparkles the attribute of the first active Agent in Sweet Scare', () => {
  const by = (
    atMs: number,
    owner: CharacterKey,
    attribute: string,
    active = owner
  ) => ({ ...hit(atMs, owner, { attribute }), active })
  const ledger = [
    { ...bomb(0), active: 'Yuzuha' as const },
    // Off-field attacks don't count.
    by(500, 'Burnice', 'fire', 'Yuzuha'),
    by(1000, 'Miyabi', 'physical'),
    by(1500, 'Miyabi', 'ice'),
    by(2000, 'Burnice', 'fire'),
    // The next Sweet Scare starts over.
    bomb(10000),
    by(11000, 'Burnice', 'fire'),
  ]
  const matches = enemyEvents(ledger, enemy, undefined, squad('Yuzuha'))
  expect(matches).toEqual([
    {
      type: 'effect',
      actor: 'Yuzuha',
      condition: 'flavorMatch',
      // Frost
      value: 4,
      atMs: 1501,
      durationMs: 8500,
    },
    expect.objectContaining({ value: 2, atMs: 11001, durationMs: 39000 }),
  ])
})

it('lets Sparkles build up an Anomaly that others deal', () => {
  const ledger = [
    bomb(0),
    hit(1000, 'Lucy', builds('fire', 100)),
    sparkles(2000, 200),
    // Without a match, they are Physical.
    bomb(12000),
    sparkles(13000, 399),
  ]
  const events = enemyEvents(ledger, enemy, undefined, squad('Yuzuha', 'Lucy'))
  expect(events.filter((e) => e.type === 'anomaly')).toMatchObject([
    { attribute: 'fire', actor: 'Lucy', atMs: 2001 },
  ])
  const burns = events.filter((e) => e.type === 'hit')
  expect(burns).toHaveLength(20)
  for (const burn of burns) expect(burn).toMatchObject({ owner: 'Lucy' })
})

it('lets Ultimates inflict Anomalies right after a Disorder', () => {
  const anomalies = (name: string) => {
    const { event, hit: result } = hit(2000, 'Grace', builds('electric', 300))
    const formula = { ...event.formula, name }
    return enemyEvents(
      [
        hit(0, 'Lucy', builds('fire', 300)),
        hit(1000, 'Piper', builds('physical', 400)),
        { event: { ...event, formula }, hit: result },
      ],
      enemy
    ).filter((e) => e.type === 'anomaly').length
  }
  expect(anomalies('BasicAttackHighPressureSpike_3')).toBe(2)
  expect(anomalies('UltimateDemolitionBlastBeware_0')).toBe(3)
})

/** The Stuns, with the kits of these members at this Mindscape */
const stuns = (
  ledger: Parameters<typeof enemyEvents>[0],
  actor: CharacterKey,
  mindscape = 0
) =>
  enemyEvents(ledger, enemy, undefined, {
    ...squad(actor),
    mindscapes: new Map([[actor, mindscape]]),
    reactions: kitReactions[actor]!.filter(
      (r) => (r.mindscape ?? 0) <= mindscape
    ).map((reaction) => ({ actor, reaction })),
  }).flatMap((e) => (e.type === 'stun' ? [`${e.atMs} ${e.durationMs}`] : []))

it('makes a Stun longer, before or during it', () => {
  const daze = hit(1000, 'Lucy', { daze: 100 })
  // Dialyn's attack counts before the Stun only, and once.
  const paper = (atMs: number) =>
    heavy(atMs, 'Dialyn', 'EXSpecialAttackPaper_0')
  expect(stuns([daze], 'Dialyn')).toEqual(['1001 5000'])
  expect(stuns([paper(0), paper(500), daze], 'Dialyn')).toEqual(['1001 7000'])
  expect(stuns([daze, paper(2000)], 'Dialyn')).toEqual(['1001 5000'])
  // Banyue's counts during it. The enemy collects no Daze until its end.
  const peaks = heavy(2000, 'Banyue', 'BasicAttackCrushingPeaks_0')
  const again = [6500, 8500].map((t) => hit(t, 'Lucy', { daze: 100 }))
  expect(stuns([daze, peaks, ...again], 'Banyue')).toEqual([
    '1001 7000',
    '8501 5000',
  ])
})

it('needs Windswept for the longer Stun of Pyrois', () => {
  const ledger = [
    hit(0, 'Velina', builds('wind', 150)),
    hit(1000, 'Lucy', { daze: 100 }),
    heavy(2000, 'Pyrois', 'UltimateUnboundSwordstorm_0'),
  ]
  expect(stuns(ledger, 'Pyrois', 6)).toEqual(['1001 8000'])
  expect(stuns(ledger, 'Pyrois', 5)).toEqual(['1001 5000'])
  expect(stuns(ledger.slice(1), 'Pyrois', 6)).toEqual(['1001 5000'])
})

it('ends the Stun with a Totalize, which takes the time that is left', () => {
  const ledger = [
    hit(0, 'Lucy', { daze: 100 }),
    heavy(2001, 'Hugo', 'EXSpecialAttackSoulHunterPunishment_0'),
  ]
  expect(stuns(ledger, 'Hugo')).toEqual(['1 2001'])
  // 5s of Stun, of which 2s are over and 1s is for the last Chain Attack.
  expect(
    enemyEvents(ledger, enemy, undefined, squad('Hugo')).filter(
      (e) => e.type === 'effect'
    )
  ).toMatchObject([{ condition: 'stun_left', value: 2 }])
  // The attack that Stuns the enemy can't end the same Stun.
  const { event } = heavy(0, 'Hugo', 'EXSpecialAttackSoulHunterPunishment_0')
  const own = { event, hit: { damage: 1, daze: 100 } }
  expect(stuns([own], 'Hugo')).toEqual(['1 5000'])
})

it('makes Shock longer with Discordant Echo, up to a limit', () => {
  const elapsed = (echoes: number[]) =>
    enemyEvents(
      [
        hit(0, 'Kafka', builds('electric', 300)),
        ...echoes.map((t) => heavy(t, 'Kafka', 'BasicAttackDiscordantEcho_0')),
        hit(9500, 'Lucy', builds('fire', 600)),
      ],
      enemy,
      undefined,
      squad('Kafka', 'Lucy')
    ).flatMap((e) =>
      e.type === 'hit' && e.formula.name === 'disorderDmgInst_electric'
        ? [e.elapsedMs]
        : []
    )[0]
  const [none, one, two] = [[], [1000], [1000, 2000]].map(elapsed)
  expect(none! - one!).toBe(3000)
  // 11s are left then, and no more than 13s can be.
  expect(none! - two!).toBe(5000)
})

it('summons a cyclone of Velina with every Vortex that has Windbite', () => {
  const rows = (mindscape: number, ...times: number[]) => {
    const events = enemyEvents(
      [
        hit(0, 'Velina', builds('wind', 150)),
        ...times.map((t) => hit(t, 'Lucy', builds('fire', 900))),
      ],
      enemy,
      undefined,
      {
        ...squad('Velina', 'Lucy'),
        mindscapes: new Map([
          ['Velina', mindscape],
          ['Lucy', 0],
        ]),
      }
    )
    const cyclones = events.flatMap((e) =>
      e.type === 'hit' && /Cyclone_0/.test(e.formula.name)
        ? [e.formula.name]
        : []
    )
    return ['CondensedCyclone_0', 'SweepingCyclone_0'].map(
      (name) => cyclones.filter((row) => row === name).length
    )
  }
  // One use of the first hits seven times, one of the second ten times.
  expect(rows(0, 1000)).toEqual([7, 0])
  // No Windbite within 3s
  expect(rows(0, 1000, 3000)).toEqual([7, 0])
  expect(rows(0, 1000, 5000)).toEqual([14, 0])
  expect(rows(0, 1000, 5000, 9000)).toEqual([14, 10])
  // With Mindscape 2, Windswept gives the first point.
  expect(rows(2, 1000, 5000)).toEqual([7, 10])
})
