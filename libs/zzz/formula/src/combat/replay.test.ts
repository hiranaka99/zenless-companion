import {
  type CombatEvent,
  type CombatResource,
  type CombatTrial,
  replayCombat,
} from './replay'

// Arbitrary units and actors, independent of any playable kit.
const active = 'Anby'
const energy: CombatResource = {
  owner: active,
  key: 'energy',
  initial: 4,
  cap: 6,
  perSecond: 2,
}
const action = {
  type: 'action',
  actor: active,
  key: 'test',
  costs: { energy: 2 },
  cooldownMs: 200,
} as const
const hit = {
  type: 'hit',
  owner: active,
  formula: { sheet: active, name: 'test', dim: 'standardDmg' },
} as const
const model = {
  validateEffect() {},
  evaluate: () => ({ damage: 7 }),
}
function run(events: CombatEvent[], options: Partial<CombatTrial> = {}) {
  return replayCombat(
    [active, 'Zhao'],
    { durationMs: 2000, active, resources: [energy], events, ...options },
    model
  )
}

it('records independent balances including overflow, passive generation and field time through the end', () => {
  const grant = {
    type: 'gain',
    owner: active,
    key: 'energy',
    amount: 3,
  } as const
  const result = run(
    [
      { ...grant, atMs: 500 },
      { ...action, atMs: 500 },
      { type: 'swap', to: 'Zhao', atMs: 1000 },
      { ...action, actor: 'Zhao', atMs: 1000 },
      { ...hit, atMs: 1500, trigger: 'Zhao' },
      { ...hit, atMs: 2000 },
    ],
    { resources: [energy, { ...energy, owner: 'Zhao', perSecond: 0 }] }
  )
  expect(result.status).toBe('complete')
  expect(result.agents).toEqual([
    { owner: active, fieldMs: 1000, damage: 7 },
    { owner: 'Zhao', fieldMs: 1000, damage: 0 },
  ])
  expect(result.dps).toBe(3.5)
  expect(result.balances[0]).toMatchObject({
    generated: 7,
    wasted: 3,
    spent: 2,
    current: 6,
  })
  expect(result.balances[1]).toMatchObject({
    generated: 0,
    spent: 2,
    current: 2,
  })
  expect(result.ledger[0].balances[0].current).toBe(6)
  expect(result.ledger[1].balances[0].current).toBe(4)
})

it('rejects a multi-resource spend atomically and stops before later damage', () => {
  const events: CombatEvent[] = [
    { ...hit, atMs: 0 },
    { ...action, atMs: 1000, costs: { energy: 4, charges: 2 } },
    { ...hit, atMs: 1000 },
  ]
  const result = run(events, {
    resources: [energy, { owner: active, key: 'charges', cap: 2, initial: 1 }],
  })
  expect(result.failure?.reason).toMatch(/Insufficient charges/)
  expect(result.elapsedMs).toBe(1000)
  expect(result.balances.map((b) => b.current)).toEqual([6, 1])
  expect(result.ledger).toHaveLength(1)
  expect(result.damage).toBe(7)
  expect(result.dps).toBeUndefined()
})

it('uses half-open cooldown and Stun windows, preserving input order at equal times', () => {
  const events: CombatEvent[] = [
    { ...action, atMs: 0 },
    { ...hit, atMs: 0 },
    { type: 'stun', atMs: 0, durationMs: 200 },
    { ...hit, atMs: 0 },
    { ...hit, atMs: 200 },
    { ...action, atMs: 200 },
  ]
  const result = run(events)
  expect(result.status).toBe('complete')
  expect(result.ledger.filter((e) => e.hit).map((e) => e.stunned)).toEqual([
    false,
    true,
    false,
  ])
  expect(result.stunnedMs).toBe(200)
  expect(run([...events, { ...action, atMs: 399 }]).failure?.reason).toMatch(
    /cooldown/
  )
})

it('keeps cooldowns local to the acting member', () => {
  const result = run([
    { ...action, atMs: 0 },
    { type: 'swap', to: 'Zhao', atMs: 10 },
    { ...action, actor: 'Zhao', atMs: 10, costs: {} },
    { type: 'swap', to: active, atMs: 20 },
    { ...action, atMs: 20 },
  ])
  expect(result.failure?.index).toBe(4)
  expect(result.failure?.reason).toMatch(/cooldown/)
})

it('checks trial setup before running events', () => {
  expect(() => run([], { durationMs: 0 })).toThrow()
  expect(() => run([], { resources: [energy, energy] })).toThrow(/Duplicate/)
  expect(() => run([], { resources: [{ ...energy, initial: 7 }] })).toThrow(
    /cap/
  )
  expect(() =>
    run([], { resources: [{ ...energy, perSecond: Number.NaN }] })
  ).toThrow()
  expect(() => run([], { active: 'Billy' })).toThrow(/squad/)
})

it('returns a partial trace for invalid transitions and non-finite quantities', () => {
  const invalid: CombatEvent[] = [
    { ...hit, atMs: -1 },
    { ...hit, atMs: 0.1 },
    { ...hit, atMs: 2001 },
    { ...hit, atMs: Number.NaN },
    { ...hit, atMs: 10, trigger: 'Billy' },
    { ...hit, atMs: 10, owner: 'Billy' },
    { ...action, atMs: 10, actor: 'Zhao' },
    { ...action, atMs: 10, costs: { energy: -1 } },
    { ...action, atMs: 10, costs: { unknown: 1 } },
    {
      type: 'gain',
      owner: active,
      key: 'energy',
      amount: Number.POSITIVE_INFINITY,
      atMs: 10,
    },
    { type: 'swap', to: active, atMs: 10 },
    { type: 'stun', durationMs: 0, atMs: 10 },
  ]
  for (const event of invalid) {
    const result = run([event])
    expect(result.failure?.index).toBe(0)
    expect(result.damage).toBe(0)
  }
  expect(
    run([
      { ...hit, atMs: 5 },
      { ...hit, atMs: 4 },
    ]).failure?.index
  ).toBe(1)
})

it('scales every part of a partial hit and rejects an impossible share', () => {
  const full = { damage: 10, daze: 4, buildup: 2, attribute: 'fire' }
  const replay = (share: number) =>
    replayCombat(
      [active],
      {
        durationMs: 100,
        active,
        events: [
          { ...hit, atMs: 0, share },
          { ...hit, atMs: 50, share: 0.75 },
        ],
      },
      { ...model, evaluate: () => full }
    )
  const result = replay(0.25)
  expect(result.ledger[0].hit).toEqual({
    damage: 2.5,
    daze: 1,
    buildup: 0.5,
    attribute: 'fire',
  })
  expect(result.breakdown).toMatchObject([{ count: 1, damage: 10 }])
  for (const share of [0, 1.1, Number.NaN])
    expect(replay(share).failure).toMatchObject({
      index: 0,
      reason: 'Invalid share of a hit',
    })
})

it('scales Daze and buildup by shares of their own', () => {
  const { ledger } = replayCombat(
    [active],
    {
      durationMs: 100,
      active,
      events: [
        { ...hit, atMs: 0, share: 0.5, dazeShare: 0.25 },
        { ...hit, atMs: 50, buildupShare: 0.5 },
      ],
    },
    { ...model, evaluate: () => ({ damage: 10, daze: 4, buildup: 2 }) }
  )
  expect(ledger.map((entry) => entry.hit)).toEqual([
    { damage: 5, daze: 1, buildup: 1 },
    { damage: 10, daze: 4, buildup: 1 },
  ])
})

it('keeps an effect that several members have for each of them', () => {
  const seen: (string | undefined)[][] = []
  const effect = (atMs: number, onlyFor: 'Anby' | 'Zhao') =>
    ({
      type: 'effect',
      atMs,
      actor: active,
      condition: 'test',
      value: 1,
      durationMs: 1000,
      onlyFor,
    }) as const
  replayCombat(
    [active, 'Zhao'],
    {
      durationMs: 2000,
      active,
      events: [
        effect(0, 'Anby'),
        effect(500, 'Zhao'),
        { ...hit, atMs: 600 },
        { ...hit, atMs: 1200 },
      ],
    },
    {
      ...model,
      evaluate: (_, state) => {
        seen.push(state.effects.map((e) => e.onlyFor))
        return { damage: 7 }
      },
    }
  )
  expect(seen).toEqual([['Anby', 'Zhao'], ['Zhao']])
})

it('recovers with the Energy Regen of each state, even between events', () => {
  const resources = [
    { ...energy, initial: 0, cap: 100, perSecond: 'enerRegen' as const },
  ]
  const trial: CombatTrial = {
    durationMs: 2000,
    active,
    resources,
    events: [
      {
        type: 'effect',
        atMs: 500,
        actor: active,
        condition: 'test',
        value: 1,
        durationMs: 1000,
      },
    ],
  }
  const result = replayCombat([active], trial, {
    ...model,
    enerRegen: (_, { effects }) => (effects.length ? 3 : 1),
  })
  // 0.5s and 0.5s at 1 per second, and 1s at 3
  expect(result.balances[0].current).toBe(4)
  expect(() => replayCombat([active], trial, model)).toThrow(
    'cannot read Energy Regen'
  )
})
