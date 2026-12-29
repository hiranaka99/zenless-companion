import { compile } from '@zenless-companion/pando/engine'
import {
  allDiscSetKeys,
  allDiscSlotKeys,
  type DiscSetKey,
  type DiscSlotKey,
  discMaxLevel,
  discSlotToMainStatKeys,
} from '@zenless-companion/zzz/consts'
import {
  defaultOptConfig,
  type ICachedDisc,
  type OptConfig,
} from '@zenless-companion/zzz/db'
import { maxedDevWengine } from '@zenless-companion/zzz/db/devData'
import {
  conditionalEntries,
  enemy,
  loadFormulaSheets,
  own,
  ownBuff,
  Read,
  teamData,
  withPreset,
  zzzCalculatorWithEntries,
} from '@zenless-companion/zzz/formula'
import * as Ellen from '@zenless-companion/zzz/formula/meta/char/Ellen'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vitest'
import { benchmarkSearches } from '../benchmarkSearches'
import { buildDetachedSolverBase } from './config'
import { remainingRolls, scoreRolls } from './discRolls'
import {
  compareUpgrades,
  findUpgrades,
  getUpgradeDiscs,
  type Upgrade,
  type UpgradeSetup,
} from './index'
import { discStats, readStats } from './request'
import { wornBy } from './solverTestUtils'
import * as support from './supportForDealerTestUtils'
import { createDiscScorer } from './upgrades'

const key = 'Ellen'
const engine = { ...maxedDevWengine('DeepSeaVisitor'), id: 'engine' }
const target = Ellen.formulas.standardDmgInst.tag

beforeAll(async () => {
  await loadFormulaSheets([key], [engine.key], [], allDiscSetKeys)
})

let ids = 0
const disc = (
  slotKey: DiscSlotKey,
  setKey: DiscSetKey,
  change: Partial<ICachedDisc> = {}
): ICachedDisc => ({
  id: `disc${ids++}`,
  setKey,
  slotKey,
  rarity: 'S',
  mainStatKey: discSlotToMainStatKeys[slotKey][0],
  substats: [
    { key: 'crit_', upgrades: 1 },
    { key: 'crit_dmg_', upgrades: 1 },
    { key: 'pen', upgrades: 1 },
    { key: 'anomProf', upgrades: 1 },
  ],
  level: 15,
  location: '',
  lock: false,
  trash: false,
  ...change,
})
type Equipped = UpgradeSetup['equipped']
const wear = (...sets: DiscSetKey[]): Equipped =>
  Object.fromEntries(
    sets.map((set, i) => {
      const slot = allDiscSlotKeys[i]
      return [slot, disc(slot, set, { location: key })]
    })
  )

/** The calculator that Optimize shows for this gear. */
const calculator = (equipped: Equipped, withEngine = true) =>
  zzzCalculatorWithEntries([
    ...teamData([key]),
    ...wornBy(key, withEngine ? engine : undefined, Object.values(equipped)),
    ...withPreset('preset0', ownBuff.common.critMode.add('avg')),
    ...withPreset(
      'preset0',
      conditionalEntries(
        'WoodpeckerElectro',
        key,
        null
      )('crit_basic_dodge_ex', 3),
      conditionalEntries('PolarMetal', key, null)('freeze_shatter', 1)
    ),
    enemy.common.def.add(953),
    enemy.common.unstun_.add(1),
  ]).withTag({ src: key, dst: key, preset: 'preset0' })
const equippedValue = (equipped: Equipped) =>
  calculator(equipped).compute(new Read(target, undefined)).val

const setup = (equipped: Equipped, withEngine = true): UpgradeSetup => ({
  characterKey: key,
  calc: calculator(equipped, withEngine),
  target: [{ tag: target, multiplier: 1 }],
  wengine: withEngine ? engine : undefined,
  equipped,
})

/** Score the same rolls with the whole target, before any slot is fixed. */
function checkAgainstFullTarget(
  input: UpgradeSetup,
  candidates: ICachedDisc[]
) {
  const { characterKey, calc, target, wengine, equipped } = input
  const { nodes } = buildDetachedSolverBase(
    {
      characterKey,
      calc,
      frames: target,
      statFilters: [],
      discSets: allDiscSetKeys,
      setFilter2: [],
      setFilter4: [],
      wengines: wengine ? [wengine] : [],
    },
    true
  )
  const reads = readStats(nodes)
  const evaluate = compile(nodes, 'q', allDiscSlotKeys.length)
  const build = allDiscSlotKeys.map((slot) => {
    const worn = equipped[slot]
    return worn ? discStats(worn, reads) : {}
  })
  const [current] = evaluate(build)
  const score = createDiscScorer(input)
  for (const candidate of candidates) {
    const swapped = [...build]
    const index = allDiscSlotKeys.indexOf(candidate.slotKey)
    const result = scoreRolls(
      candidate,
      remainingRolls(candidate),
      (finished) => {
        swapped[index] = discStats(finished, reads)
        return evaluate(swapped)[0]
      },
      current
    )
    expect(score(candidate)).toStrictEqual({
      ...result,
      current,
      disc: candidate,
      equipped: equipped[candidate.slotKey],
    })
  }
}

describe('slot scoring matches the full target exactly', () => {
  const wood = 'WoodpeckerElectro'
  const polar = 'PolarMetal'
  const first = disc('1', polar, { level: 0 })
  const candidates = [
    first,
    disc('2', wood, { rarity: 'A', level: discMaxLevel.A }),
    disc('3', polar, {
      rarity: 'B',
      level: 0,
      substats: first.substats.slice(0, 2),
    }),
    disc('4', polar, { mainStatKey: 'atk_', level: 0 }),
    disc('5', wood, {
      mainStatKey: 'ice_dmg_',
      level: 0,
      substats: first.substats.slice(0, 3),
    }),
    disc('6', wood, { mainStatKey: 'atk_', level: 0 }),
    // Reuse a slot with a different set and main stat.
    disc('5', polar, { mainStatKey: 'pen_' }),
  ]
  test('swaps that complete one set bonus and break another', () => {
    checkAgainstFullTarget(
      setup(wear(wood, wood, wood, polar, polar)),
      candidates
    )
    checkAgainstFullTarget(
      setup(wear(wood, wood, wood, wood, polar)),
      candidates
    )
  })
  test('several hits including Attribute Anomaly and Disorder', async () => {
    const { target } = (await benchmarkSearches())['5 hits']
    checkAgainstFullTarget({ ...setup(wear(polar)), target }, candidates)
  })
  test('no W-Engine or equipped discs', () => {
    checkAgainstFullTarget(setup({}, false), candidates)
  })
  test('support gear scored by a teammate’s hits', async () => {
    await support.loadSquadSheets()
    const discs = support.allBuilds[0]
    checkAgainstFullTarget(
      {
        characterKey: support.support,
        calc: support.squad(discs),
        target: support.severalHits,
        wengine: support.engine,
        equipped: Object.fromEntries(discs.map((d) => [d.slotKey, d])),
      },
      candidates
    )
  })
})

/** The values with each finished version of a disc really equipped. */
function finishedValues(equipped: Equipped, candidate: ICachedDisc) {
  const [w, x, y, z] = candidate.substats.map(({ upgrades }) => upgrades)
  const rolls = 5 - Math.floor(candidate.level / 3)
  const values: number[] = []
  for (let i = 0; i <= rolls; i++)
    for (let j = 0; j <= rolls - i; j++)
      for (let k = 0; k <= rolls - i - j; k++) {
        const upgrades = [w + i, x + j, y + k, z + rolls - i - j - k]
        const finished = {
          ...candidate,
          level: 15,
          substats: candidate.substats.map(({ key }, n) => ({
            key,
            upgrades: upgrades[n],
          })),
        }
        values.push(
          equippedValue({ ...equipped, [candidate.slotKey]: finished })
        )
      }
  return values
}
const close = (actual: number, expected: number) =>
  expect(actual / expected).toBeCloseTo(1, 10)

describe('a disc’s best and worst case equal the target with that disc equipped', () => {
  const pair: DiscSetKey[] = ['SwingJazz', 'SwingJazz']
  test.each<[string, DiscSetKey[], DiscSlotKey, DiscSetKey]>([
    [
      'when the swap completes a 4-piece set',
      [
        'WoodpeckerElectro',
        'WoodpeckerElectro',
        'WoodpeckerElectro',
        'PolarMetal',
        ...pair,
      ],
      '4',
      'WoodpeckerElectro',
    ],
    [
      'when it breaks one',
      [
        'WoodpeckerElectro',
        'WoodpeckerElectro',
        'WoodpeckerElectro',
        'WoodpeckerElectro',
        ...pair,
      ],
      '4',
      'PolarMetal',
    ],
    [
      'in an empty slot',
      ['PolarMetal', 'PolarMetal', 'PolarMetal'],
      '4',
      'PolarMetal',
    ],
    ['on an Agent without discs', [], '1', 'PolarMetal'],
  ])('%s', (_, sets, slot, set) => {
    const equipped = wear(...sets)
    const candidate = disc(slot, set, {
      level: slot === '1' ? 9 : 0,
      ...(slot === '4' && { mainStatKey: 'atk_' as const }),
    })
    const score = createDiscScorer(setup(equipped))
    const result = score(candidate)
    if (result.kind !== 'rolled') throw new Error('Expected rolls')
    const values = finishedValues(equipped, candidate)
    close(result.best, Math.max(...values))
    close(result.worst, Math.min(...values))
    close(result.current, equippedValue(equipped))
    expect(result.equipped).toBe(equipped[slot])
    expect(result.best).toBeGreaterThan(result.worst)
  })
})

// One roll of HP and ATK in ZZZ 3.4, by property ID 11103 and 12103: 37 and 6 on
// B-Rank discs (library 2000), 75 and 13 on A-Rank ones (3000).
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/FileCfg/RandPropertyLibraryTemplateTb.json#L453-L572
test.each([
  ['A', 12, 3 * 13, 2 * 75],
  ['B', 9, 3 * 6, 2 * 37],
] as const)(
  'flat ATK and HP rolls on a finished %s-Rank disc count with their game value',
  (rarity, level, atk, hp) => {
    const candidate = disc('6', 'SoulRock', {
      mainStatKey: 'def_',
      rarity,
      level,
      substats: [
        { key: 'atk', upgrades: 3 },
        { key: 'hp', upgrades: 2 },
      ],
    })
    // HP and ATK add up, so weigh them to see both in one value.
    const target = [
      { tag: own.final.atk.tag, multiplier: 1 },
      { tag: own.final.hp.tag, multiplier: 1000 },
    ]
    const score = createDiscScorer({ ...setup({}), target })
    const bare = score({ ...candidate, substats: [] })
    const result = score(candidate)
    if (result.kind !== 'exact' || bare.kind !== 'exact')
      throw new Error('Expected finished discs')
    expect(result.value - bare.value).toBeCloseTo(atk + 1000 * hp, 4)
  }
)

test('the unfinished disc that the Agent wears is compared with itself as it is now', () => {
  const equipped = wear('PolarMetal')
  const worn = { ...equipped['1']!, level: 12 }
  const result = createDiscScorer(setup({ '1': worn }))(worn)
  if (result.kind !== 'rolled') throw new Error('Expected rolls')
  close(result.current, equippedValue({ '1': worn }))
  // Slot 1 is HP, which this hit doesn't use: CRIT and PEN rolls help it, but
  // Anomaly Proficiency doesn't.
  expect(result.chance).toBe(0.75)
})

test('an upgrade in an empty slot can complete an equipped pair', async () => {
  const equipped = wear('PolarMetal')
  const candidate = disc('2', 'PolarMetal')
  const work = findUpgrades(
    { ...setup(equipped), equipped: { ...equipped, '2': undefined } },
    [candidate],
    new AbortController().signal
  )
  const [result] = (await work.next()).value!
  if (result.kind !== 'exact') throw new Error('Expected a finished disc')
  close(result.value, equippedValue({ ...equipped, '2': candidate }))
})

describe('which discs are candidates', () => {
  const filters = defaultOptConfig(key)
  const open: OptConfig = {
    ...filters,
    slot4: discSlotToMainStatKeys['4'],
    setFilter2: [],
    setFilter4: [],
    allowRainbow: true,
  }
  const candidates = (discs: ICachedDisc[], change: Partial<OptConfig> = {}) =>
    getUpgradeDiscs(
      key,
      [key, 'Soukaku', 'Lycaon'],
      { ...open, ...change },
      discs
    )

  test('the search’s level range is ignored', () => {
    expect(filters.levelLow).toBe(15)
    const discs = [0, 3, 15].map((level) => disc('1', 'PolarMetal', { level }))
    expect(candidates(discs)).toEqual(discs)
  })
  test('of the Agent’s own discs, only the unfinished ones count', () => {
    const own = (level: number) =>
      disc('1', 'PolarMetal', { level, location: key })
    const unfinished = own(14)
    expect(candidates([own(15), unfinished])).toEqual([unfinished])
    expect(
      candidates([
        disc('2', 'PolarMetal', { rarity: 'A', level: 12, location: key }),
      ])
    ).toEqual([])
  })
  test('other Agents’ discs need “Use equipped discs”, and the squad’s and protected ones stay out', () => {
    const [stranger, squad, safe] = (['Ben', 'Soukaku', 'Lycaon'] as const).map(
      (location) => disc('1', 'PolarMetal', { location })
    )
    expect(candidates([stranger, squad, safe])).toEqual([])
    expect(candidates([stranger, squad, safe], { useEquipped: true })).toEqual([
      stranger,
    ])
  })
  test('main stat filters apply', () => {
    const crit = disc('4', 'PolarMetal', { mainStatKey: 'crit_', substats: [] })
    const hp = disc('4', 'PolarMetal', { mainStatKey: 'hp_' })
    expect(candidates([crit, hp], { slot4: ['crit_'] })).toEqual([crit])
  })
  test('sets that no accepted build can contain are left out', () => {
    const [polar, woodpecker, swing] = (
      ['PolarMetal', 'WoodpeckerElectro', 'SwingJazz'] as const
    ).map((set) => disc('1', set))
    const discs = [polar, woodpecker, swing]
    const both = {
      setFilter4: ['PolarMetal'],
      setFilter2: ['WoodpeckerElectro'],
    } satisfies Partial<OptConfig>
    expect(candidates(discs, both)).toEqual([polar, woodpecker])
    expect(candidates(discs, { setFilter4: ['PolarMetal'] })).toEqual(discs)
  })
})

test('ranks by average gain, with discs that miss substats last, by best case', () => {
  const upgrade = (id: string, result: object, current = 100) =>
    ({ ...result, current, disc: { id } }) as Upgrade
  const list = [
    upgrade('best 300', { kind: 'unknown', worst: 0, best: 300 }),
    upgrade('average 110', { kind: 'rolled', average: 110, best: 500 }),
    upgrade('best 400', { kind: 'unknown', worst: 0, best: 400 }),
    upgrade('exact 120', { kind: 'exact', value: 120 }),
    upgrade('average 130', { kind: 'rolled', average: 130, best: 140 }),
    // Another Agent's target can be on another scale.
    upgrade('half more', { kind: 'exact', value: 3 }, 2),
  ]
  expect(list.sort(compareUpgrades).map(({ disc }) => disc.id)).toEqual([
    'half more',
    'average 130',
    'exact 120',
    'average 110',
    'best 400',
    'best 300',
  ])
})

describe('working through many discs', () => {
  const equipped = wear('PolarMetal')
  const discs = Array.from({ length: 300 }, () =>
    disc('4', 'PolarMetal', { level: 0, mainStatKey: 'atk_' })
  )
  // Otherwise a fast machine gets through all of them in one batch
  beforeEach(() => {
    let now = 0
    vi.spyOn(performance, 'now').mockImplementation(() => now++)
  })
  afterEach(() => vi.restoreAllMocks())
  test('gives every result in turn, and lets the page work in between', async () => {
    let turns = 0
    const timer = setInterval(() => turns++, 0)
    const found: Upgrade[] = []
    let batches = 0
    for await (const batch of findUpgrades(
      setup(equipped),
      discs,
      new AbortController().signal
    )) {
      batches++
      found.push(...batch)
    }
    clearInterval(timer)
    expect(found.map(({ disc }) => disc)).toEqual(discs)
    expect(batches).toBeGreaterThan(1)
    expect(turns).toBeGreaterThan(0)
  })
  test('stops as soon as it is aborted', async () => {
    const controller = new AbortController()
    const found: Upgrade[] = []
    for await (const batch of findUpgrades(
      setup(equipped),
      discs,
      controller.signal
    )) {
      found.push(...batch)
      controller.abort()
    }
    expect(found.length).toBeGreaterThan(0)
    expect(found.length).toBeLessThan(discs.length)
  })
  test('does nothing if it is aborted before it starts', async () => {
    const work = findUpgrades(setup(equipped), discs, AbortSignal.abort())
    expect((await work.next()).done).toBe(true)
  })
})
