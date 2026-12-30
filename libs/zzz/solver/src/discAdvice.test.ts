import {
  checkDiscRule,
  pendingDiscActions,
} from '@zenless-companion/zzz/solver/disc-advice'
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
// Synthetic, finished Swap tied with the equipped build.
const tied = {
  status: 'done',
  upgrade: {
    disc: {
      ...piece,
      id: 'copy',
      level: 15,
      rarity: 'S',
      location: '',
      lock: false,
      trash: false,
    },
    equipped: undefined,
    current: 1,
    kind: 'exact',
    value: 1,
    eligibleBest: 1,
    swap: { value: 1 },
  },
} satisfies WatchEvidence['comparison']
const watches: WatchEvidence[] = [
  {
    agent: 'Billy',
    trial: { status: 'done', useful: ['atk_'] },
    comparison: tied,
  },
  {
    agent: 'Ellen',
    trial: { status: 'done', useful: ['atk_'] },
    comparison: tied,
  },
]

test('only enabled rules for a watched Agent request a lock, even with an immediate upgrade', () => {
  const better = {
    ...watches[1],
    comparison: {
      ...tied,
      upgrade: {
        ...tied.upgrade,
        value: 2,
        eligibleBest: 2,
        swap: { value: 2 },
      },
    },
  }
  const rule = { ...futureRule, starting: 0, agent: better.agent }
  for (const rules of [[], [{ ...rule, enabled: false }], [futureRule]]) {
    expect(getDiscAdvice(piece, [{ ...better, rules }])).toMatchObject({
      verdict: 'consider',
      primary: { agent: 'Ellen', gain: 'immediate' },
      pendingLock: false,
    })
  }
  const eligible = [watches[0], { ...better, rules: [rule] }]
  expect(getDiscAdvice(piece, eligible, false)).toMatchObject({
    verdict: 'lock',
    primary: { agent: 'Ellen', matchedRule: rule },
    pendingLock: true,
  })
  expect(getDiscAdvice(piece, eligible, true)).toMatchObject({
    verdict: 'lock',
    primary: { agent: 'Ellen', gain: 'immediate', useful: ['atk_'] },
    pendingLock: false,
  })
})

test('counts one pending lock across wearers and keeps only unfinished leveling after confirmation', () => {
  const eligible = watches.map((watch) => ({
    ...watch,
    rules: [{ ...futureRule, starting: 0, agent: watch.agent }],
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
      { ...watches[1], trial: { status, useful: [] } },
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

test('a missing or unfinished comparison leaves a profile miss unresolved', () => {
  const miss = { ...piece, mainStatKey: 'hp_' as const }
  for (const status of [
    undefined,
    'working',
    'partial',
    'unavailable',
    'failed',
  ] as const) {
    const advice = getDiscAdvice(miss, [
      { ...watches[0], comparison: status && { status } },
    ])
    expect(advice.verdict).toBeUndefined()
    expect(advice.checks[0].comparison?.status).toBe(status ?? 'unavailable')
  }
})

test('even a guaranteed improvement at max level needs a rule to recommend Lock', () => {
  for (const chance of [0.25, 0.5, 0.75, 1]) {
    const evidence: WatchEvidence[] = [
      {
        ...watches[0],
        comparison: {
          status: 'done',
          upgrade: {
            ...tied.upgrade,
            kind: 'rolled',
            chance,
            worst: 1,
            best: 2,
            eligibleBest: 2,
            average: 1 + chance,
            goalChance: 1,
          },
        },
      },
    ]
    expect(getDiscAdvice(piece, evidence)).toMatchObject({
      verdict: 'consider',
      pendingLock: false,
      primary: {
        gain: 'potential',
        comparison: { upgrade: { chance, goalChance: 1 } },
      },
    })
  }
})

test('keeps untested combinations open and suggests upgrades without recommending a lock', () => {
  const miss = { ...piece, mainStatKey: 'hp_' as const }
  const advice = (combination: WatchEvidence['combination']) =>
    getDiscAdvice(miss, [{ ...watches[0], combination }])
  expect(advice('incomplete').verdict).toBeUndefined()
  expect(advice({ value: 2 })).toMatchObject({
    verdict: 'consider',
    pendingLock: false,
    primary: { gain: 'rearranged' },
  })
  const projection = {
    ...tied.upgrade,
    kind: 'rolled' as const,
    swap: { value: 2 },
    worst: 1,
    best: 2,
    eligibleBest: 2,
    average: 1.5,
    chance: 0.25,
  }
  // The current level may be outside the Search range.
  expect(advice({ projection }).verdict).toBe('consider')
  expect(advice({ projection: { ...projection, chance: 1 } })).toMatchObject({
    verdict: 'consider',
    pendingLock: false,
    primary: { gain: 'potential' },
  })
})

const futureRule = {
  agent: 'Billy',
  name: 'Future',
  enabled: true,
  future: true,
  sets: ['SwingJazz', 'WoodpeckerElectro'],
  slots: ['4', '5'],
  mains: { 4: ['crit_dmg_'], 5: ['pen_'] },
  required: ['atk_'],
  preferred: ['pen'],
  starting: 1,
} satisfies import('@zenless-companion/zzz/db').DiscRule

test('one copy can satisfy overlapping keep rules without a build or measured gain', () => {
  const watch: WatchEvidence = {
    agent: 'Billy',
    trial: { status: 'noDiscs', useful: [] },
    rules: [
      futureRule,
      { ...futureRule, name: 'Now', future: false },
      { ...futureRule, name: 'Missing', required: ['hp_'] },
      { ...futureRule, name: 'Off', enabled: false },
      { ...futureRule, name: 'Other', agent: 'Ellen' },
    ],
  }
  const advice = getDiscAdvice({ ...piece, level: 0 }, [watch])
  expect(advice).toMatchObject({
    verdict: 'lock',
    pendingLock: true,
    primary: {
      matchedRule: futureRule,
      comparison: { status: 'unavailable' },
      complete: false,
      rules: [
        { rule: { name: 'Future' }, matched: true, starting: 1 },
        { rule: { name: 'Now' }, matched: true },
        { rule: { name: 'Missing' }, matched: false, missing: ['hp_'] },
      ],
    },
  })
  expect(advice.primary.comparison.upgrade).toBeUndefined()
  for (const change of [
    { slotKey: '5' },
    { mainStatKey: 'atk_' },
    { setKey: 'PolarMetal' },
  ] as const)
    expect(
      getDiscAdvice({ ...piece, level: 0, ...change }, [watch]).pendingLock
    ).toBe(false)
})

test('the main stat meets its own requirement without counting as a starting line', () => {
  const rule = {
    ...futureRule,
    slots: ['4', '6'],
    mains: { 4: ['crit_'] },
    required: ['crit_'],
    preferred: ['crit_dmg_', 'atk_'],
    starting: 2,
  } satisfies import('@zenless-companion/zzz/db').DiscRule
  const check = (
    mainStatKey: 'crit_' | 'enerRegen_',
    keys: ('crit_' | 'crit_dmg_' | 'atk_' | 'hp')[],
    change = {}
  ) =>
    checkDiscRule(
      { ...rule, ...change },
      {
        ...piece,
        level: 0,
        slotKey: mainStatKey === 'crit_' ? '4' : '6',
        mainStatKey,
        substats: keys.map((key) => ({ key, upgrades: 1 })),
      },
      { status: 'unavailable' }
    )
  expect(check('crit_', ['crit_dmg_', 'atk_'])).toMatchObject({
    matched: true,
    missing: [],
    starting: 2,
  })
  expect(check('crit_', ['crit_dmg_', 'hp'])).toMatchObject({
    matched: false,
    starting: 1,
    minimum: 2,
  })
  // Other main stats still need the substat.
  expect(check('enerRegen_', ['crit_dmg_', 'atk_'])).toMatchObject({
    matched: false,
    missing: ['crit_'],
  })
  // Only one useful substat can appear beside this main stat.
  const one = { preferred: ['crit_dmg_'] }
  expect(check('crit_', ['crit_dmg_'], one)).toMatchObject({
    matched: true,
    minimum: 1,
  })
  expect(check('crit_', ['hp'], one).matched).toBe(false)
  expect(check('enerRegen_', ['crit_'], one).matched).toBe(false)
})

test('rule cutoffs include equality, use improvement odds and leave missing evidence unresolved', () => {
  const rolled = {
    ...tied.upgrade,
    kind: 'rolled',
    chance: 0.25,
    goalChance: 1,
    worst: 1,
    best: 2,
    eligibleBest: 2,
    average: 1.25,
  } as const
  const evaluate = (
    chance: number,
    comparison: WatchEvidence['comparison'],
    level = 0,
    starting = 0
  ) =>
    getDiscAdvice({ ...piece, level }, [
      {
        ...watches[0],
        comparison,
        rules: [{ ...futureRule, chance, starting }],
      },
    ])
  const known = { status: 'done', upgrade: rolled } as const
  expect(evaluate(25, known)).toMatchObject({
    pendingLock: true,
    primary: { rules: [{ matched: true, chance: 0.25 }] },
  })
  expect(evaluate(26, known).pendingLock).toBe(false)
  // Use the unrounded mean, including outcomes that cannot improve.
  const estimated = (high: number) =>
    evaluate(25, {
      status: 'done',
      upgrade: {
        ...tied.upgrade,
        kind: 'unknown',
        worst: 1,
        best: 2,
        eligibleBest: 2,
        fourthChances: [
          { key: 'pen', chance: high },
          { key: 'def', chance: 0 },
        ],
      },
    })
  expect(estimated(0.5)).toMatchObject({
    pendingLock: true,
    primary: { rules: [{ matched: true, averaged: true, chance: 0.25 }] },
  })
  expect(estimated(0.499)).toMatchObject({
    pendingLock: false,
    primary: { rules: [{ chanceMet: false, unknown: false }] },
  })
  for (const comparison of [
    undefined,
    tied,
    { status: 'done', upgrade: { ...rolled, kind: 'unknown' } },
  ] as const)
    expect(evaluate(1, comparison)).toMatchObject({
      pendingLock: false,
      primary: { rules: [{ matched: false, chance: undefined }] },
    })
  expect(evaluate(25, known, 3, 1)).toMatchObject({
    pendingLock: false,
    primary: {
      complete: false,
      rules: [{ matched: false, starting: undefined }],
    },
  })
  const improved = {
    status: 'done',
    upgrade: { ...rolled, swap: { value: 2 } },
  } as const
  expect(evaluate(26, improved)).toMatchObject({
    verdict: 'consider',
    pendingLock: false,
  })
  expect(evaluate(25, improved)).toMatchObject({
    verdict: 'lock',
    primary: { gain: 'immediate', rules: [{ matched: true }] },
  })
})

test('a custom guide replaces sets, main stats and trial picks without overriding measured upgrades', () => {
  const guide = {
    sets: ['SwingJazz'],
    slot4: ['hp_'],
    slot5: ['def_'],
    slot6: ['atk_'],
    useful: ['pen'],
  } satisfies WatchEvidence['guide']
  const watch = { ...watches[0], guide }
  const candidate = {
    ...piece,
    setKey: 'SwingJazz',
    mainStatKey: 'hp_',
  } as const
  expect(getDiscAdvice(piece, [watch]).verdict).toBe('noMatch')
  expect(
    getDiscAdvice({ ...piece, setKey: 'SwingJazz' }, [watch]).verdict
  ).toBe('noMatch')
  expect(getDiscAdvice(candidate, [watch]).verdict).toBe('future')
  expect(
    getDiscAdvice({ ...candidate, substats: [{ key: 'pen', upgrades: 1 }] }, [
      {
        ...watch,
        trial: { status: 'unavailable', useful: [] },
      },
    ])
  ).toMatchObject({
    verdict: 'consider',
    primary: { useful: ['pen'], profileComplete: true, manualSubstats: true },
  })
  expect(
    getDiscAdvice(piece, [
      {
        ...watch,
        comparison: {
          ...tied,
          upgrade: { ...tied.upgrade, swap: { value: 2 } },
        },
      },
    ]).verdict
  ).toBe('consider')
})
