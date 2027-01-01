import { allDiscSubStatKeys } from '@zenless-companion/zzz/consts'
import { type ICachedDisc, initialOptConfig } from '@zenless-companion/zzz/db'
import { own } from '@zenless-companion/zzz/formula'
import { beforeAll, expect, test } from 'vitest'
import {
  createDiscComparison,
  createGoalDiscScorer,
  findDiscAlternative,
  findGoalUpgrades,
  type GoalUpgrade,
  getDiscAdvice,
  type UpgradeSetup,
} from './index'
import {
  allBuilds,
  engine,
  loadSquadSheets,
  severalHits,
  squad,
  support,
  targetTotal,
} from './supportForDealerTestUtils'

beforeAll(loadSquadSheets)

const worn = allBuilds[0]
const candidate: ICachedDisc = {
  ...worn[0],
  level: 9,
  location: support,
  substats: [
    { key: 'pen', upgrades: 1 },
    { key: 'atk', upgrades: 2 },
    { key: 'crit_', upgrades: 2 },
    { key: 'crit_dmg_', upgrades: 2 },
  ],
}
const build = (first: ICachedDisc) => [first, ...worn.slice(1)]
const target = [{ tag: own.final.pen.tag, multiplier: 1 }]
const setup = (): UpgradeSetup => ({
  calc: squad(build(candidate)),
  characterKey: support,
  equipped: Object.fromEntries(build(candidate).map((d) => [d.slotKey, d])),
  target,
  wengine: engine,
})
const filters = { ...initialOptConfig(), allowRainbow: true }

test('a known final value can match the goal without improving, unless the fixed W-Engine is excluded', () => {
  const finished = {
    ...candidate,
    level: 15,
    substats: candidate.substats.map((s) =>
      s.key === 'atk' ? { ...s, upgrades: s.upgrades + 2 } : s
    ),
  }
  const value = targetTotal(squad(build(finished)), target)
  const score = (minimum: number, optWengine = false) =>
    createGoalDiscScorer(setup(), {
      minimum,
      filters: { ...filters, optWengine, wEngineTypes: [] },
    })(finished)
  expect(score(value)).toMatchObject({
    kind: 'exact',
    value,
    current: value,
    meetsGoal: true,
  })
  expect(score(value + 0.0001).meetsGoal).toBe(false)
  expect(score(value, true)).toMatchObject({
    blocked: 'engine',
    meetsGoal: false,
  })
})

test('a teammate’s final roll gives a separate goal outcome for every possible fourth stat', async () => {
  // B-Rank with one starting substat, two gained and one left (discSubstatRollData).
  const known = candidate.substats
    .slice(1)
    .map(({ key }) => ({ key, upgrades: 1 }))
  const unfinished: ICachedDisc = {
    ...candidate,
    rarity: 'B',
    level: 6,
    substats: known,
  }
  const outcomes = allDiscSubStatKeys
    .filter(
      (key) =>
        key !== candidate.mainStatKey && !known.some((s) => s.key === key)
    )
    .map((key) =>
      targetTotal(
        squad(
          build({
            ...unfinished,
            level: 9,
            substats: [...known, { key, upgrades: 1 }],
          })
        ),
        severalHits
      )
    )
  const minimum = Math.max(...outcomes)
  const results: GoalUpgrade[] = []
  for await (const batch of findGoalUpgrades(
    { ...setup(), target: severalHits },
    [unfinished],
    { minimum, filters },
    new AbortController().signal
  ))
    results.push(...batch)
  expect(results[0]).toMatchObject({ kind: 'unknown', meetsGoal: true })
  expect(results[0]).not.toHaveProperty('average')
  expect(results[0]).not.toHaveProperty('chance')
  expect(results[0]).not.toHaveProperty('goalChance')
  if (results[0].kind !== 'unknown') throw Error('Expected bounds')
  expect(results[0].worst).toBeCloseTo(Math.min(...outcomes), 8)
  expect(results[0].best).toBeCloseTo(minimum, 8)
  const chances = results[0].fourthGoalChances
  expect(chances).toHaveLength(outcomes.length)
  expect(chances?.map(({ chance }) => chance)).toEqual(
    outcomes.map((value) => Number(Math.abs(value - minimum) < 1e-8))
  )
})

test('a disc that breaks a required set stays visible without claiming a solution', () => {
  const score = createGoalDiscScorer(setup(), {
    minimum: 1,
    filters: {
      ...filters,
      allowRainbow: false,
      setFilter4: ['WoodpeckerElectro'],
      setFilter2: ['BranchBladeSong'],
    },
  })
  expect(score(candidate)).toMatchObject({ meetsGoal: true, goalChance: 1 })
  const swap = {
    ...candidate,
    id: 'alternative',
    setKey: 'BranchBladeSong',
  } as const
  expect(score(swap)).toMatchObject({
    disc: swap,
    equipped: candidate,
    blocked: 'sets',
    swap: { blocked: 'sets', lostSet: { key: 'WoodpeckerElectro', count: 4 } },
    meetsGoal: false,
    eligibleBest: undefined,
    goalChance: 0,
    chance: 0,
  })
})

test('an unfinished build still gets odds from Live Farming, but never meets a goal', async () => {
  const rules = {
    minimum: 1,
    filters: {
      ...filters,
      allowRainbow: false,
      setFilter4: ['WoodpeckerElectro'],
      setFilter2: ['BranchBladeSong'],
    } as typeof filters,
    keepsGear: [],
  }
  const gear = (discs: ICachedDisc[]): UpgradeSetup => ({
    ...setup(),
    calc: squad(discs),
    equipped: Object.fromEntries(discs.map((d) => [d.slotKey, d])),
  })
  async function compare(
    worn: ICachedDisc[],
    disc: ICachedDisc,
    change: Partial<typeof filters> = {}
  ) {
    const { value: batch } = await createDiscComparison(gear(worn), {
      ...rules,
      filters: { ...rules.filters, ...change },
    })([disc], new AbortController().signal).next()
    return batch?.[0].upgrade
  }
  const fresh = { ...candidate, id: 'fresh' }
  const odds = { kind: 'rolled', chance: 7 / 16, goalChance: 0 }
  // The same rolls decide as in a finished build. An empty slot always loses.
  const upgrade = await compare([candidate], fresh)
  expect(upgrade).toMatchObject({
    ...odds,
    unfinished: 'sets',
    meetsGoal: false,
    swap: { meetsGoal: false },
  })
  expect(upgrade?.blocked).toBeUndefined()
  expect(await compare([], fresh)).toMatchObject({ chance: 1, goalChance: 0 })
  expect(createGoalDiscScorer(gear([]), rules)(fresh)).toMatchObject({
    blocked: 'sets',
    chance: 0,
  })
  // A set outside the filters is no progress.
  const other = { ...fresh, setKey: 'SwingJazz' } as const
  expect(await compare([], other)).toMatchObject({ blocked: 'sets', chance: 0 })
  // Nor may a Swap undo the four pieces while the other two are missing.
  const four = build(candidate).filter(
    ({ setKey }) => setKey === 'WoodpeckerElectro'
  )
  expect(four).toHaveLength(4)
  const branch = { ...fresh, setKey: 'BranchBladeSong' } as const
  expect(await compare(four, branch)).toMatchObject({ blocked: 'sets' })
  expect(await compare(four, fresh)).toMatchObject(odds)
  // Another slot's main stat isn't this disc's fault, but its own is.
  const main = build(candidate).find(({ slotKey }) => slotKey === '4')!
  const change = { slot4: [] }
  expect(await compare(build(candidate), fresh, change)).toMatchObject({
    ...odds,
    unfinished: 'main',
  })
  expect(
    await compare(build(candidate), { ...main, id: 'main' }, change)
  ).toMatchObject({ blocked: 'main' })
})

test('only eligible rolls count toward the inclusive goal and a strict improvement', () => {
  // Equip each of the 16 ordered pairs independently of the roll model.
  const outcomes = candidate.substats.flatMap((_, a) =>
    candidate.substats.map((_, b) => {
      const finished = {
        ...candidate,
        level: 15,
        substats: candidate.substats.map(({ key, upgrades }, i) => ({
          key,
          upgrades: upgrades + Number(i === a) + Number(i === b),
        })),
      }
      return targetTotal(squad(build(finished)), target)
    })
  )
  const minimum = outcomes[1] // exactly one PEN roll
  const score = createGoalDiscScorer(setup(), {
    minimum,
    filters: {
      ...filters,
      statFilters: [
        {
          tag: { q: 'pen', qt: 'final' },
          value: minimum,
          isMax: true,
          disabled: false,
        },
        {
          tag: { q: 'pen', qt: 'final' },
          value: 0,
          isMax: true,
          disabled: true,
        },
      ],
    },
  })
  expect(score(candidate)).toMatchObject({
    kind: 'rolled',
    chance: 6 / 16,
    goalChance: 6 / 16,
    eligibleBest: minimum,
    best: Math.max(...outcomes),
    worst: Math.min(...outcomes),
    average: outcomes.reduce((a, b) => a + b) / 16,
  })
})

test('a direct Swap must meet limits today, even when some finished rolls qualify', () => {
  const better = {
    ...candidate,
    substats: candidate.substats.map((s) =>
      s.key === 'pen' ? { ...s, upgrades: 2 } : s
    ),
  }
  const today = targetTotal(squad(build(better)), target)
  const score = createGoalDiscScorer(setup(), {
    minimum: today,
    filters: {
      ...filters,
      statFilters: [
        {
          tag: { q: 'pen', qt: 'final' },
          value: today + 1,
          isMax: false,
          disabled: false,
        },
      ],
    },
  })
  // One or both of the next two rolls must raise PEN.
  expect(score(better)).toMatchObject({
    swap: { value: today, blocked: 'limits', meetsGoal: false },
    kind: 'rolled',
    chance: 7 / 16,
    goalChance: 7 / 16,
  })
})

test('reports projected odds and immediate upgrades without recommending a lock', () => {
  // One roll left. ATK and ATK% each improve this Target, the other two tie.
  const disc: ICachedDisc = {
    ...candidate,
    level: 12,
    substats: [
      { key: 'atk', upgrades: 2 },
      { key: 'atk_', upgrades: 2 },
      { key: 'crit_', upgrades: 2 },
      { key: 'crit_dmg_', upgrades: 2 },
    ],
  }
  const score = createGoalDiscScorer(
    {
      ...setup(),
      calc: squad(build(disc)),
      equipped: { ...setup().equipped, '1': disc },
      target: [{ tag: own.final.atk.tag, multiplier: 1 }],
    },
    { minimum: 1, filters }
  )
  const check = (copy: ICachedDisc) =>
    getDiscAdvice(copy, [
      {
        agent: support,
        trial: { status: 'done', useful: [] },
        comparison: { status: 'done', upgrade: score(copy) },
      },
    ])
  expect(check(disc)).toMatchObject({
    pendingLock: false,
    verdict: 'consider',
    primary: {
      gain: 'potential',
      comparison: { upgrade: { chance: 0.5 } },
    },
  })
  const worse = {
    ...disc,
    substats: disc.substats.map((s) =>
      s.key === 'atk_' ? { ...s, upgrades: 1 } : s
    ),
  }
  expect(check(worse).pendingLock).toBe(false)
  const finished = {
    ...disc,
    level: 15,
    substats: disc.substats.map((s) =>
      s.key === 'atk' ? { ...s, upgrades: 3 } : s
    ),
  }
  const result = check(finished)
  expect(result).toMatchObject({
    pendingLock: false,
    verdict: 'consider',
    primary: {
      gain: 'immediate',
      comparison: { upgrade: { kind: 'exact' } },
    },
  })
  expect(result.primary.comparison?.upgrade).not.toHaveProperty('chance')
})

test('reserved gear and missing Targets cannot turn into a miss or a lock', async () => {
  const piece = { ...candidate, location: 'Billy' as const }
  const limits = {
    filters: { ...filters, useEquipped: true },
    keepsGear: ['Billy' as const],
  }
  for (const [input, status] of [
    [setup(), 'reserved'],
    [{ ...setup(), target: [] }, 'unavailable'],
  ] as const) {
    const compare = createDiscComparison(input, limits)
    const { value: batch } = await compare(
      [piece],
      new AbortController().signal
    ).next()
    if (!batch) throw new Error('Expected a comparison')
    expect(batch[0]).toMatchObject({ disc: piece, status })
    expect(
      getDiscAdvice(piece, [
        {
          agent: support,
          trial: { status: 'done', useful: [] },
          comparison: batch[0],
        },
      ]).verdict
    ).toBeUndefined()
  }
})

test('a fourth stat gets its own upgrade odds without assuming its drop weight', async () => {
  const compare = createDiscComparison(setup(), { filters, keepsGear: [] })
  const piece: ICachedDisc = {
    ...candidate,
    level: 0,
    substats: candidate.substats
      .slice(1)
      .map(({ key }) => ({ key, upgrades: 1 })),
  }
  const { value: batch, done } = await compare(
    [piece],
    new AbortController().signal
  ).next()
  if (done) throw new Error('Expected a comparison')
  expect(batch[0]).toMatchObject({
    status: 'done',
    upgrade: { kind: 'unknown', eligibleBest: expect.any(Number) },
  })
  expect(batch[0].upgrade).not.toHaveProperty('chance')
  expect(batch[0].upgrade).not.toHaveProperty('goalChance')
  const chances = batch[0].upgrade?.fourthChances
  if (!chances) throw new Error('Expected fourth-stat chances')
  expect(chances.map(({ key }) => key)).toEqual(
    allDiscSubStatKeys.filter(
      (key) =>
        key !== piece.mainStatKey && !piece.substats.some((s) => s.key === key)
    )
  )
  // Only PEN as the fourth stat can win, and it needs at least one of the
  // remaining four enhancements. The first roll reveals the fourth stat.
  for (const { key, chance } of chances)
    expect(chance).toBeCloseTo(key === 'pen' ? 1 - (3 / 4) ** 4 : 0, 12)
  const advice = getDiscAdvice(piece, [
    {
      agent: support,
      trial: { status: 'done', useful: [] },
      comparison: batch[0],
    },
  ])
  expect(advice.pendingLock).toBe(false)
  expect(advice.verdict).toBe('consider')
  expect(advice.primary.complete).toBe(false)
})

test('fourth-stat odds count misses against filters and require exactly three known stats', () => {
  const piece = {
    ...candidate,
    level: 0,
    substats: candidate.substats
      .slice(1)
      .map(({ key }) => ({ key, upgrades: 1 })),
  }
  const cap = targetTotal(
    squad(
      build({
        ...candidate,
        substats: candidate.substats.map((s) =>
          s.key === 'pen' ? { ...s, upgrades: 2 } : s
        ),
      })
    ),
    target
  )
  const score = createGoalDiscScorer(setup(), {
    minimum: targetTotal(squad(build(candidate)), target),
    filters: {
      ...filters,
      statFilters: [
        {
          tag: { q: 'pen', qt: 'final' },
          value: cap,
          isMax: true,
          disabled: false,
        },
      ],
    },
  })
  const odds = score(piece).fourthChances
  // Only exactly one PEN enhancement beats the equipped build under this cap.
  expect(odds?.find((s) => s.key === 'pen')?.chance).toBeCloseTo(
    4 * (1 / 4) * (3 / 4) ** 3,
    12
  )
  // A tie also meets the goal, but rolls above the cap still fail.
  const goal = score(piece).fourthGoalChances
  expect(goal?.find((s) => s.key === 'pen')?.chance).toBeCloseTo(
    (3 / 4) ** 4 + 4 * (1 / 4) * (3 / 4) ** 3,
    12
  )
  expect(
    score({ ...piece, substats: piece.substats.slice(1) }).fourthChances
  ).toBeUndefined()
})

test('uses the same equipped PEN for both observations and an eligible alternative with rolls left', async () => {
  const rules = {
    agent: support,
    filters: { ...filters, useEquipped: true },
    keepsGear: ['Billy'],
  } as const
  const compare = createDiscComparison(setup(), rules)
  const signal = new AbortController().signal
  const after = {
    ...candidate,
    level: 12,
    substats: candidate.substats.map((s) =>
      s.key === 'atk' ? { ...s, upgrades: 3 } : s
    ),
  }
  const outcomes = []
  for await (const batch of compare([candidate, after], signal))
    outcomes.push(...batch)
  // Under the existing uniform roll model, PEN must be raised at least
  // once out of two rolls before the miss, then on the only roll left.
  expect(outcomes.map((o) => o.upgrade)).toMatchObject([
    { kind: 'rolled', chance: 7 / 16 },
    { kind: 'rolled', chance: 1 / 4 },
  ])
  const spare = { ...candidate, id: 'spare', location: '' as const }
  const alternative = await findDiscAlternative(
    after,
    [
      after,
      { ...spare, id: 'reserved', location: 'Billy' },
      { ...spare, id: 'tie', level: 15 },
      spare,
    ],
    rules,
    compare,
    new Map(),
    signal
  )
  expect(alternative).toMatchObject({
    disc: spare,
    kind: 'rolled',
    chance: 7 / 16,
  })
})

test('a reached teammate Target cannot promote a tie, and a missed limit identifies the geared stat', async () => {
  const minimum = targetTotal(squad(build(candidate)), severalHits)
  const limit = {
    tag: { q: 'pen', qt: 'final' },
    value: 0,
    isMax: true,
    disabled: false,
  } as const
  const compare = (limited: boolean) =>
    createDiscComparison(
      { ...setup(), target: severalHits },
      {
        minimum,
        filters: {
          ...filters,
          statFilters: limited ? [{ ...limit, disabled: true }, limit] : [],
        },
        keepsGear: [],
      }
    )
  // Two extra CRIT rolls on the support cannot improve the dealer's hits.
  const copy = {
    ...candidate,
    id: 'finished',
    level: 15,
    substats: candidate.substats.map((s) =>
      s.key === 'crit_' ? { ...s, upgrades: s.upgrades + 2 } : s
    ),
  }
  const check = async (limited: boolean) => {
    const { value: batch } = await compare(limited)(
      [copy],
      new AbortController().signal
    ).next()
    if (!batch) throw new Error('Expected a comparison')
    return getDiscAdvice(copy, [
      {
        agent: support,
        trial: { status: 'done', useful: [] },
        comparison: batch[0],
      },
    ])
  }
  const tied = await check(false)
  expect(tied.checks[0].comparison.upgrade).toMatchObject({
    meetsGoal: true,
    swap: { meetsGoal: true },
  })
  expect(tied.pendingLock).toBe(false)
  const blocked = await check(true)
  expect(blocked.checks[0].comparison.upgrade).toMatchObject({
    swap: { blocked: 'limits', missedLimits: [limit], meetsGoal: false },
  })
  expect(blocked.pendingLock).toBe(false)
})

test('a watched goal applies its level range separately to the Swap and projected rolls', async () => {
  const better = {
    ...candidate,
    substats: candidate.substats.map((s) =>
      s.key === 'pen' ? { ...s, upgrades: 2 } : s
    ),
  }
  async function check(levelLow: number, levelHigh: number, minimum?: number) {
    const compare = createDiscComparison(setup(), {
      minimum,
      filters: { ...filters, levelLow, levelHigh },
      keepsGear: [],
    })
    const { value: batch } = await compare(
      [better],
      new AbortController().signal
    ).next()
    if (!batch) throw new Error('Expected a comparison')
    return getDiscAdvice(better, [
      {
        agent: support,
        trial: { status: 'done', useful: [] },
        comparison: batch[0],
      },
    ])
  }
  const future = await check(15, 15, 1)
  expect(future.checks[0].comparison.upgrade).toMatchObject({
    swap: { blocked: 'level', meetsGoal: false },
    kind: 'rolled',
    chance: 1,
    goalChance: 1,
  })
  expect(future.primary.gain).toBe('potential')
  const now = await check(0, 12, 1)
  expect(now.checks[0].comparison.upgrade).toMatchObject({
    swap: { meetsGoal: true },
    blocked: 'level',
    chance: 0,
    goalChance: 0,
  })
  expect(now.primary.gain).toBe('immediate')
  const excluded = await check(10, 12, 1)
  expect(excluded.pendingLock).toBe(false)
  expect(excluded.checks[0].comparison.upgrade?.eligibleBest).toBeUndefined()
  expect((await check(10, 12)).primary.gain).toBe('immediate')
})
