import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  type Enemy,
  enemyEvents,
  recordedEnemy,
  type SquadAnomalies,
  trackEnemy,
} from './enemy'
import { kitReactions } from './reactions'
import type { CombatEvent, HitResult } from './replay'

const enemy: Enemy = {
  daze: 100,
  stunMs: 5000,
  buildup: { physical: [400, 800], wind: [150, 270, 300], other: [300, 600] },
  chainAttacks: 3,
  attackEveryMs: 20000,
}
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
    [
      e.atMs,
      e.type,
      e.type === 'hit' ? `${e.owner} ${e.formula.name}` : '',
      e.type === 'hit' ? (e.share ?? 1).toFixed(2) : '',
    ]
      .filter(Boolean)
      .join(' ')
  )

it('stuns when the Daze is full, and collects none during a Stun', () => {
  const daze = (atMs: number) => hit(atMs, 'Lucy', { daze: 60 })
  expect(
    seen(enemyEvents([0, 1000, 2000, 5000, 7000, 8000].map(daze), enemy))
  ).toEqual(['1001 stun', '8001 stun'])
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
  expect(enemyEvents(ledger, enemy, new Set(['Lucy', 'Piper']))).toMatchObject([
    { type: 'stun', atMs: 1001 },
    { type: 'gain', owner: 'Piper', amount: 20 },
  ])
})

it('shares an Anomaly by buildup and raises the next threshold', () => {
  const ledger = [
    hit(0, 'Piper', builds('physical', 100)),
    hit(1000, 'Jane', builds('physical', 300)),
    // 400 is not enough for the second one.
    hit(2000, 'Jane', builds('physical', 400)),
    hit(3000, 'Jane', builds('physical', 400)),
  ]
  expect(seen(enemyEvents(ledger, enemy))).toEqual([
    '1001 anomaly',
    '1001 hit Jane anomalyDmgInst 0.75',
    '1001 hit Piper anomalyDmgInst 0.25',
    '3001 anomaly',
    '3001 hit Jane anomalyDmgInst 1.00',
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
    ...[501, 1001, 1501, 2001].map((t) => `${t} hit Lucy anomalyDmgInst 1.00`),
    '2201 hit Lucy disorderDmgInst_fire 1.00',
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

it('ticks Shock once a second at most, and only for heavy attacks', () => {
  const ledger = [
    hit(0, 'Grace', builds('electric', 300)),
    ...[500, 1200, 4000, 11000].map((t) => heavy(t, 'Lucy', 'row')),
    hit(6000, 'Lucy', {}),
  ].sort((a, b) => a.event.atMs - b.event.atMs)
  expect(seen(enemyEvents(ledger, enemy))).toEqual([
    '1 anomaly',
    '501 hit Grace anomalyDmgInst 1.00',
    '4001 hit Grace anomalyDmgInst 1.00',
  ])
})

it('ticks Corruption for any attack', () => {
  const ledger = [
    hit(0, 'Vivian', builds('ether', 300)),
    ...[500, 1200, 1500].map((t) => hit(t, 'Lucy', {})),
  ]
  expect(seen(enemyEvents(ledger, enemy))).toEqual([
    '1 anomaly',
    '501 hit Vivian anomalyDmgInst 1.00',
    '1501 hit Vivian anomalyDmgInst 1.00',
  ])
})

it('gives Decibels to whoever causes something, and half to the others', () => {
  const tracker = trackEnemy(enemy, new Set<CharacterKey>(['Lucy']))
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
    { atMs: 2001, owner: 'Lucy', creditTo: 'Promeia' },
  ])
  expect(ablooms[1].share).toBeCloseTo(1 / 3)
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
    '1 hit Alice anomalyDmgInst 1.00',
    '3101 hit Alice disorderDmgInst_physical 1.00',
    '3101 anomaly',
    '3101 hit Alice anomalyDmgInst 1.00',
  ])
})

it('stores three Voidflares and spends them with some attacks only', () => {
  const ledger = [
    ...[0, 1, 2, 3].map((i) =>
      hit(1000 * i, i % 2 ? 'Piper' : 'Lucy', {
        ...(i % 2 ? builds('physical', 800) : builds('fire', 600)),
      })
    ),
    heavy(5000, 'Remielle', 'UltimateDazzlingCurtainCall_0'),
    heavy(6000, 'Remielle', 'BasicAttackRainbowsEnd_0'),
    heavy(7000, 'Remielle', 'BasicAttackRainbowsEnd_0'),
  ]
  const flares = reacting(ledger, 'Remielle').filter((e) =>
    e.formula.name.includes('luminize')
  )
  expect(flares.map((e) => e.atMs)).toEqual([
    5001, 5001, 5001, 6001, 6001, 6001,
  ])
  expect(flares[0].owner).toBe('Remielle')
})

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
  for (const burn of burns)
    expect(burn).toMatchObject({ owner: 'Lucy', share: 1 })
})
