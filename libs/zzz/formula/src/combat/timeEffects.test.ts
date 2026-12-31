import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { bangbooAttacks } from './bangboo'
import { damageRef } from './damageRef'
import type { EffectRule, FollowUp } from './effectRules'
import type { CombatEvent } from './replay'
import { type OwnedRule, timeEffects } from './timeEffects'

const row = (name: string, owner: CharacterKey = 'Soldier11') =>
  ({
    type: 'hit',
    owner,
    formula: { sheet: owner, name, dim: 'standardDmg' },
  }) as const
const basic = row('BasicAttackFireSuppression_0')
const ex = row('EXSpecialAttackFerventFire_0')
const lucyEx = row('EXSpecialAttackHomeRun_0', 'Lucy')
const at = (atMs: number, event: object) => ({ ...event, atMs }) as CombatEvent
const cast = (kind: string, actor: CharacterKey = 'Soldier11', costs = {}) => ({
  type: 'action',
  actor,
  key: kind,
  kind,
  costs,
})

/** The windows as `from-to value`. Origins are the events' positions */
function windows(
  rule: EffectRule,
  events: CombatEvent[],
  {
    durationMs = 20000,
    origins = events.map((_, i) => i) as (number | undefined)[],
    active = 'Soldier11' as CharacterKey,
    ...owned
  }: Partial<OwnedRule> & {
    durationMs?: number
    origins?: (number | undefined)[]
    active?: CharacterKey
  } = {}
) {
  const { trial } = timeEffects({ active, durationMs, events }, origins, [
    {
      actor: 'Soldier11',
      sheet: 'TheBrimstone',
      condition: 'test',
      mindscape: 0,
      rule,
      ...owned,
    },
  ])
  const effects = trial.events.flatMap((e) => (e.type === 'effect' ? [e] : []))
  return effects.map(({ atMs, durationMs, value }, i) => {
    // Each one stays until the next one has replaced it.
    const next = effects[i + 1]?.atMs ?? Number.POSITIVE_INFINITY
    return `${atMs}-${Math.min(atMs + durationMs, next)} ${value}`
  })
}

it('keeps the old stacks for the hit that renews them', () => {
  const events = [0, 1000].map((ms) => at(ms, basic))
  const rule = { on: [{ hit: ['basic'] }], ms: 5000, max: 2 } as const
  const { trial } = timeEffects(
    { active: 'Soldier11', durationMs: 20000, events },
    [0, 1],
    [
      {
        actor: 'Soldier11',
        sheet: 'TheBrimstone',
        condition: 'test',
        mindscape: 0,
        rule,
      },
    ]
  )
  const [first, second] = trial.events.filter((e) => e.type === 'effect')
  expect(first.atMs + first.durationMs).toBeGreaterThan(second.atMs)
})

it('restarts all stacks together, or runs each on its own time', () => {
  const events = [0, 1000, 2000].map((ms) => at(ms, basic))
  const on = [{ hit: ['basic'] }] as const
  expect(windows({ on, ms: 5000, max: 2 }, events)).toEqual([
    '0-1000 1',
    '1000-7000 2',
  ])
  // The third stack replaces the oldest.
  expect(windows({ on, ms: 5000, max: 2, timers: 'separate' }, events)).toEqual(
    ['0-1000 1', '1000-6000 2', '6000-7000 1']
  )
  expect(windows({ on, ms: 5000, max: 3, timers: 'decay' }, events)).toEqual([
    '0-1000 1',
    '1000-2000 2',
    '2000-7000 3',
    '7000-12000 2',
    '12000-17000 1',
  ])
})

it('counts one stack per member', () => {
  const rule: EffectRule = {
    on: [{ hit: 'any', by: 'squad' }],
    ms: 5000,
    max: 4,
    timers: 'member',
  }
  expect(
    windows(rule, [at(0, basic), at(1000, basic), at(2000, lucyEx)])
  ).toEqual(['0-2000 1', '2000-6000 2', '6000-7000 1'])
})

it('respects cooldowns and one trigger per action', () => {
  const events = [0, 400, 600].map((ms) => at(ms, basic))
  const on = [{ hit: 'any' }] as const
  expect(windows({ on, ms: 1000, max: 9, everyMs: 500 }, events)).toEqual([
    '0-600 1',
    '600-1600 2',
  ])
  expect(
    windows({ on, ms: 1000, max: 9, oncePerAction: true }, events, {
      origins: [0, 0, 1],
    })
  ).toEqual(['0-600 1', '600-1600 2'])
})

it('starts an effect after the hit that grants it', () => {
  const events = [at(100, ex), at(100, basic)]
  const { trial, origins } = timeEffects(
    { active: 'Soldier11', durationMs: 1000, events },
    [7, 8],
    [
      {
        actor: 'Soldier11',
        sheet: 'Soldier11',
        condition: 'test',
        mindscape: 0,
        rule: { on: [{ hit: ['exSpecial'] }], ms: 500 },
      },
    ]
  )
  expect(trial.events.map((e) => e.type)).toEqual(['hit', 'effect', 'hit'])
  expect(origins).toEqual([7, 7, 8])
})

it('reads actions, their costs and attacks without an action', () => {
  const rule: EffectRule = { on: [{ cast: ['exSpecial'] }], ms: 1000 }
  expect(
    windows(rule, [
      at(0, cast('exSpecial')),
      at(2000, cast('basic')),
      at(4000, cast('exSpecial', 'Lucy')),
      at(6000, ex),
      at(8000, { ...ex, automatic: true }),
    ])
  ).toEqual(['0-1000 1', '8000-9000 1'])
  const spent = [at(0, cast('exSpecial', 'Soldier11', { energy: 45 }))]
  expect(windows({ on: [{ energy: 25 }], ms: 1000, max: 9 }, spent)).toEqual([
    '0-1000 1',
  ])
  expect(
    windows({ on: [{ energy: 10, each: true }], ms: 1000, max: 9 }, spent)
  ).toEqual(['0-1000 4'])
})

it('keeps attribute, member and Mindscape limits', () => {
  const events = [at(0, ex), at(2000, lucyEx)]
  const only = (trigger: object) =>
    windows({ on: [{ hit: 'any', ...trigger }], ms: 1000 }, events, {
      mindscape: 1,
    })
  expect(only({ attribute: 'own' })).toEqual(['0-1000 1'])
  expect(only({ attribute: 'ice' })).toEqual([])
  expect(only({ by: 'others' })).toEqual(['2000-3000 1'])
  expect(only({ by: 'squad' })).toHaveLength(2)
  expect(only({ mindscape: 2 })).toEqual([])
})

it('follows the field, Anomalies and Stuns', () => {
  const swaps = [
    at(1000, { type: 'swap', to: 'Lucy' }),
    at(3000, { type: 'swap', to: 'Soldier11' }),
    at(4000, { type: 'swap', to: 'Lucy' }),
    at(5000, { type: 'swap', to: 'Soldier11' }),
  ]
  const short = { durationMs: 6000 }
  expect(windows({ while: 'offField' }, swaps, short)).toEqual([
    '1000-3000 1',
    '4000-5000 1',
  ])
  expect(
    windows({ while: 'offField', lingerMs: 500, lingerEveryMs: 7500 }, swaps)
  ).toEqual(['1000-3000 1', '3000-3500 1', '4000-5000 1'])
  expect(
    windows({ on: [{ enter: true }], ms: 500, everyMs: 4000 }, swaps, short)
  ).toEqual(['0-500 1', '5000-5500 1'])

  const burn = {
    type: 'anomaly',
    actor: 'Lucy',
    attribute: 'fire',
    durationMs: 5000,
  }
  const events = [
    at(0, basic),
    at(1000, burn),
    at(2000, basic),
    at(3000, { ...burn, attribute: 'physical' }),
    at(4000, basic),
    at(5000, { type: 'stun', durationMs: 4000 }),
  ]
  expect(windows({ while: { anomaly: 'fire' } }, events)).toEqual([
    '1000-3000 1',
  ])
  expect(
    windows({ on: [{ hit: 'any', during: 'fire' }], ms: 1000 }, events)
  ).toEqual(['2000-3000 1'])
  // Until the enemy recovers
  expect(
    windows(
      { on: [{ anomaly: 'any', by: 'squad' }], ms: 'stun', max: 4 },
      events
    )
  ).toEqual(['1000-3000 1', '3000-9000 2'])
})

it('extends, prolongs and grows effects', () => {
  const casts = [0, 5000, 6000].map((ms) => at(ms, cast('ult')))
  const on = [{ cast: ['ult'] }] as const
  // 5 s are left, then 14 s
  expect(
    windows({ on, ms: 10000, extend: { ms: 10000, belowMs: 9000 } }, casts, {
      durationMs: 60000,
    })
  ).toEqual(['0-20000 1'])

  const prolong = {
    on: { hit: 'any', by: 'others' },
    ms: 1000,
    times: 2,
  } as const
  const hits = [500, 600, 700].map((ms) => at(ms, lucyEx))
  expect(
    windows({ on, ms: 2000, prolong }, [at(0, cast('ult')), ...hits])
  ).toEqual(['0-4000 1'])
  // Without the effect there is nothing to prolong.
  expect(windows({ on, ms: 2000, prolong }, hits)).toEqual([])

  expect(
    windows({ on: [{ hit: 'any' }], ms: 1200, max: 2, growEveryMs: 500 }, [
      at(0, basic),
      at(1000, basic),
    ])
  ).toEqual(['500-1000 1', '1000-2200 2'])
})

it('counts heavy attacks, refreshes and conditions of a trigger', () => {
  const heavy = { ...basic, heavy: true }
  expect(
    windows({ on: [{ hit: 'any', heavy: true }], ms: 1000 }, [
      at(0, basic),
      at(2000, heavy),
    ])
  ).toEqual(['2000-3000 1'])
  // A refresh needs a running effect.
  const on = [
    { hit: ['exSpecial'] },
    { hit: ['basic'], refreshes: true },
  ] as const
  expect(
    windows({ on, ms: 1000 }, [at(0, basic), at(2000, ex), at(2500, basic)])
  ).toEqual(['2000-3500 1'])
  const stun = at(1000, { type: 'stun', durationMs: 1000 })
  expect(
    windows({ on: [{ hit: 'any', during: 'stun' }], ms: 500 }, [
      at(0, basic),
      stun,
      at(1500, basic),
      at(3000, basic),
    ])
  ).toEqual(['1500-2000 1'])
})

it('ends effects, and caps what a trigger adds', () => {
  expect(
    windows(
      {
        on: [{ hit: ['exSpecial'] }],
        ms: 'fight',
        end: { on: [{ hit: ['basic'] }], lingerMs: 300 },
      },
      [at(0, ex), at(1000, basic)]
    )
  ).toEqual(['0-1300 1'])
  expect(
    windows({ on: [{ hit: 'any' }], ms: 4000, extend: { capMs: 5000 } }, [
      at(0, basic),
      at(1000, basic),
    ])
  ).toEqual(['0-6000 1'])
})

describe('follow-up attacks', () => {
  const start = {
    actor: 'Lucy' as const,
    sheet: 'Lucy' as const,
    condition: 'cheerOn',
    mindscape: 6,
    rule: { on: [{ hit: ['exSpecial'] }], ms: 2500 } as EffectRule,
  }
  const answersOf = (
    followUp: FollowUp,
    events: CombatEvent[],
    potential?: number,
    origins = events.map((_, i) => i)
  ) =>
    timeEffects(
      { active: 'Soldier11', durationMs: 10000, events },
      origins,
      [{ ...start, potential }],
      { Lucy: [followUp] }
    ).trial.events.flatMap((e) =>
      e.type === 'hit' && e.automatic
        ? [`${e.atMs} ${e.owner} ${e.formula.name}`]
        : []
    )
  const followUp = {
    row: 'm6_dmg',
    everyMs: 2000,
    on: [{ hit: 'any', by: 'squad' }],
  } satisfies FollowUp
  const events = [0, 1000, 2000, 3000, 4000].map((ms) => at(ms, basic))

  it('answer attacks, faster in a Stun and only after their start', () => {
    expect(answersOf({ ...followUp, afterMs: 100 }, events)).toEqual([
      '100 Lucy m6_dmg',
      '2100 Lucy m6_dmg',
      '4100 Lucy m6_dmg',
    ])
    expect(
      answersOf({ ...followUp, stunEveryMs: 1000 }, [
        events[0],
        at(1500, { type: 'stun', durationMs: 5000 }),
        ...events.slice(2),
      ])
    ).toHaveLength(4)
    expect(
      answersOf({ ...followUp, since: [{ hit: ['exSpecial'] }] }, [
        ...events.slice(0, 3),
        at(2500, lucyEx),
        ...events.slice(3),
      ])
    ).toEqual(['2500 Lucy m6_dmg'])
  })

  it('start at once from a Mindscape on', () => {
    const since = [{ hit: ['ult'] }, { hit: ['exSpecial'] }] as const
    expect(answersOf({ ...followUp, since }, events)).toEqual([])
    // Lucy has Mindscape 6 here.
    expect(answersOf({ ...followUp, since, atOnceFrom: 6 }, events)).toEqual(
      answersOf(followUp, events)
    )
  })

  it('answer only some attacks, with several hits', () => {
    const always = { ...followUp, everyMs: 0 }
    const times = (extra: Partial<FollowUp>, origins?: number[]) =>
      answersOf({ ...always, ...extra } as FollowUp, events, 0, origins).map(
        (line) => Number.parseInt(line)
      )
    expect(times({ nth: 2 })).toEqual([1000, 3000])
    expect(times({ except: ['BasicAttackFireSuppression'] })).toEqual([])
    expect(times({ oncePerAction: true }, [0, 0, 1, 1, 2])).toEqual([
      0, 2000, 4000,
    ])
    expect(times({ nth: 3, burst: { times: 3, gapMs: 200 } })).toEqual([
      2000, 2200, 2400,
    ])
  })

  it('come more often from a Potential level on', () => {
    const faster = {
      ...followUp,
      faster: { potential: 2, everyMs: 1000 },
    }
    expect(answersOf(faster, events)).toHaveLength(3)
    expect(answersOf(faster, events, 1)).toHaveLength(3)
    expect(answersOf(faster, events, 2)).toHaveLength(5)
  })

  it('belong to the trigger, or repeat during an effect', () => {
    expect(
      answersOf(
        {
          ...followUp,
          row: 'BasicAttackFireSuppression_0',
          dealtByTrigger: true,
        },
        [events[0]]
      )
    ).toEqual(['0 Soldier11 BasicAttackFireSuppression_0'])
    expect(
      answersOf({ row: 'm6_dmg', everyMs: 1000, while: 'cheerOn' }, [
        at(500, lucyEx),
      ])
    ).toEqual(['1500 Lucy m6_dmg', '2500 Lucy m6_dmg'])
  })
})

const anomaly = (attribute: string, durationMs: number) => ({
  type: 'anomaly',
  actor: 'Lucy',
  attribute,
  durationMs,
})
const contaminated: EffectRule = {
  while: { contaminatedBy: ['fire', 'ice', 'electric', 'physical', 'ether'] },
}

it('keeps Windswept through other Anomalies, until the next one', () => {
  const events = [
    at(0, anomaly('fire', 10000)),
    at(1000, anomaly('wind', 15000)),
    at(2000, anomaly('ice', 1)),
    at(9000, anomaly('wind', 5000)),
  ]
  expect(windows({ while: { anomaly: 'wind' } }, events)).toEqual([
    '1000-14000 1',
  ])
  // Windswept takes the Burn away.
  expect(windows({ while: { anomaly: 'fire' } }, events)).toEqual(['0-1000 1'])
})

it('contaminates a Windswept enemy with the first other attribute', () => {
  const ice = row('BasicAttackArcticAmbush_0', 'Ellen')
  const events = [
    at(0, basic),
    at(1000, anomaly('wind', 10000)),
    // Neither from off the field nor by itself
    at(1200, ice),
    at(1500, { ...basic, automatic: true }),
    at(2000, basic),
    at(3000, { type: 'swap', to: 'Ellen' }),
    at(3000, ice),
    // Another Windswept starts anew.
    at(8000, anomaly('wind', 10000)),
    at(9000, ice),
  ]
  expect(windows(contaminated, events)).toEqual(['2000-8000 1', '9000-18000 2'])
})

it('starts effects only with the right Contamination', () => {
  const ice = row('BasicAttackArcticAmbush_0', 'Ellen')
  const rule = {
    on: [{ row: ['EXSpecialAttackFerventFire'], contaminated: 'ice' }],
    ms: 1000,
  } as const
  const events = [
    at(0, anomaly('wind', 10000)),
    at(1000, ex),
    at(2000, { type: 'swap', to: 'Ellen' }),
    at(2000, ice),
    at(3000, ex),
    at(12000, ex),
  ]
  // The first attack contaminated it with Fire.
  expect(windows(rule, events)).toEqual([])
  expect(
    windows(
      rule,
      events.filter((_, i) => i !== 1)
    )
  ).toEqual(['3000-4000 1'])
})

it('is on for an attack that needs it', () => {
  const events = [at(1000, basic)]
  const first = (rule: EffectRule) =>
    timeEffects(
      { active: 'Soldier11', durationMs: 20000, events },
      [0],
      [
        {
          actor: 'Soldier11',
          sheet: 'TheBrimstone',
          condition: 'test',
          mindscape: 0,
          rule,
        },
      ]
    ).trial.events[0].type
  const on = { hit: ['basic'] } as const
  expect(first({ on: [on], ms: 1000 })).toBe('hit')
  expect(first({ on: [{ ...on, needsIt: true }], ms: 1000 })).toBe('effect')
})

it('adds up parts of stacks', () => {
  const events = [0, 1000, 2000].map((ms) => at(ms, basic))
  const on = [{ hit: ['basic'], stacks: 1.5 }] as const
  expect(windows({ on, ms: 5000, max: 9 }, events)).toEqual([
    '0-1000 1',
    '1000-2000 3',
    '2000-7000 4',
  ])
})

it('counts one stack per kind of trigger', () => {
  const rule: EffectRule = {
    on: [{ hit: ['basic'] }, { hit: ['exSpecial'] }],
    ms: 5000,
    max: 2,
    timers: 'trigger',
  }
  const events = [at(0, basic), at(1000, basic), at(2000, ex)]
  expect(windows(rule, events)).toEqual([
    '0-2000 1',
    '2000-6000 2',
    '6000-7000 1',
  ])
})

it('can wait for full stacks, and switches on a choice of a list', () => {
  const on = [{ hit: ['basic'] }] as const
  const events = [at(0, basic), at(1000, basic)]
  const full: EffectRule = { on, ms: 3000, max: 2, fullMs: 9000 }
  expect(windows(full, events)).toEqual(['1000-10000 1'])
  // The stacks are gone at 4s, so a single hit after that doesn't count.
  expect(windows(full, [...events, at(5000, basic)])).toEqual(['1000-10000 1'])
  expect(windows(full, [...events, at(5000, basic), at(6000, basic)])).toEqual([
    '1000-15000 1',
  ])
  expect(windows({ on, ms: 3000, level: 2 }, events)).toEqual(['0-4000 2'])
})

it('starts and holds effects by what the kit does', () => {
  // Her Entry Skill activates an Ether Veil for 40s.
  const veil = row('EntrySkillBurstOfFrost_0', 'Zhao')
  const zhao = {
    actor: 'Zhao',
    sheet: 'Zhao',
    active: 'Zhao',
    durationMs: 60000,
  } as const
  const events = [at(1000, veil)]
  expect(
    windows({ on: [{ starts: 'etherVeil' }], ms: 5000 }, events, zhao)
  ).toEqual(['1000-6000 1'])
  expect(windows({ while: 'etherVeil', lingerMs: 2000 }, events, zhao)).toEqual(
    ['1000-43000 1']
  )
  // Soldier 11 has none.
  expect(windows({ while: 'etherVeil' }, [at(1000, basic)])).toEqual([])
})

it('ends Contamination on a Cleanse, and lets Vortex change it', () => {
  const vortex = {
    ...row('vortexDmgInst_ice', 'Velina'),
    formula: damageRef('Velina', 'vortexDmgInst_ice'),
    automatic: true,
  }
  const cleanse = row('SpecialAttackForgiveMeForNotSeeingYouOff_0', 'Roxy')
  const events = [
    at(0, anomaly('wind', 10000)),
    at(1000, basic),
    at(2000, vortex),
    at(4000, cleanse),
    at(5000, basic),
  ]
  expect(windows(contaminated, events)).toEqual([
    '1000-2000 1',
    '2000-4000 2',
    '5000-10000 1',
  ])
})

it('ends an effect after a number of uses', () => {
  const rule = {
    on: [{ hit: ['exSpecial'] }],
    ms: 'fight',
    end: { on: [{ hit: ['basic'] }], uses: 2 },
  } as const
  const events = [
    at(0, ex),
    at(1000, basic),
    at(1100, basic),
    at(2000, basic),
    at(3000, ex),
    at(4000, basic),
  ]
  // The first two belong to one attack.
  expect(windows(rule, events, { origins: [0, 1, 1, 2, 3, 4] })).toEqual([
    '0-2000 1',
    '3000-20000 1',
  ])
})

it('starts with a full gauge, and fills it again', () => {
  const rule = {
    on: [{ hit: ['exSpecial'] }],
    ms: 500,
    gauge: { full: 100, gains: [{ on: { hit: ['basic'] }, points: 50 }] },
  } as const
  const events = [
    at(0, ex),
    at(1000, basic),
    at(2000, ex),
    at(3000, basic),
    at(4000, ex),
  ]
  expect(windows(rule, events)).toEqual(['0-500 1', '4000-4500 1'])
})

it('gives an effect only to the members who triggered it', () => {
  const { trial } = timeEffects(
    {
      active: 'Soldier11',
      durationMs: 9000,
      events: [at(0, basic), at(1000, lucyEx)],
    },
    [0, 1],
    [
      {
        actor: 'Soldier11',
        sheet: 'TheBrimstone',
        condition: 'test',
        mindscape: 0,
        rule: { on: [{ hit: 'any', by: 'squad' }], ms: 5000, personal: true },
      },
    ]
  )
  expect(
    trial.events.flatMap((e) => (e.type === 'effect' ? [e.onlyFor] : []))
  ).toEqual(['Soldier11'])
})

it('counts the Bangboo and what an Agent summoned as attackers of their own', () => {
  const by = { on: [{ hit: 'any', by: 'squad' }], ms: 20000 } as const
  const boar = row('GuardBoarsSpinningSwing_0', 'Lucy')
  const events = [at(0, lucyEx), at(100, boar), at(200, boar)]
  expect(windows({ ...by, max: 9, timers: 'member' }, events)).toEqual([
    '0-100 1',
    '100-20000 2',
  ])
  const rule: EffectRule = { on: [{ bangboo: true }], ms: 1000 }
  const { firstMs } = bangbooAttacks.UltraJake
  const { trial } = timeEffects(
    { active: 'Soldier11', durationMs: firstMs + 500, events: [at(0, basic)] },
    [0],
    [
      {
        actor: 'Soldier11',
        sheet: 'TheBrimstone',
        condition: 'test',
        mindscape: 0,
        rule,
      },
    ],
    {},
    'UltraJake'
  )
  expect(trial.events.find((e) => e.type === 'effect')?.atMs).toBe(firstMs)
  expect(windows(rule, events)).toEqual([])
})

it('counts another skill later in the same action, and a Tremolo', () => {
  const rule = { on: [{ cast: ['exSpecial'] }], ms: 500 } as const
  const started = at(0, cast('basic'))
  const hits = [at(1000, basic), at(2000, ex), at(3000, ex)]
  expect(windows(rule, [started, ...hits], { origins: [0, 0, 0, 0] })).toEqual([
    '2000-2500 1',
  ])
  const tremolo = [at(0, row('Chord_1', 'AstraYao'))]
  expect(windows(rule, tremolo, { actor: 'AstraYao' })).toEqual(['0-500 1'])
})

it('tells the uses of members who attack by themselves by their rows', () => {
  const first = row('BasicAttackFireSuppression_0')
  const second = row('BasicAttackFireSuppression_1')
  const events = [first, second, first, second].map((hit, i) =>
    at(i * 100, hit)
  )
  const rule = {
    on: [{ hit: 'any' }],
    ms: 5000,
    max: 9,
    oncePerAction: true,
  } as const
  const none = { origins: events.map(() => undefined) }
  expect(windows(rule, events, none)).toEqual(['0-200 1', '200-5200 2'])
})
