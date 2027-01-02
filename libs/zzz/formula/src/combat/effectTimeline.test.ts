import '../data/testCalculator'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { loadFormulaSheets, zzzCalculatorWithEntries } from '..'
import { squadEntries } from '../data/char/testSquad'
import type { Sheet } from '../data/util'
import { damageRef } from './damageRef'
import { effectTimeline } from './effectTimeline'
import { type OwnedCondition, squadReplayer } from './formulas'
import { replayRotation } from './playRotation'
import {
  type CombatEvent,
  type CombatHit,
  type CombatState,
  replayCombat,
} from './replay'
import type { Rotation, ScheduledEvent } from './rotation'

const members: CharacterKey[] = ['Soldier11', 'Yuzuha']
const rule = { on: [{ hit: 'any' }], ms: 5000, max: 3 } as const
const condition = (
  condition: string,
  sheet: Sheet = 'Soldier11',
  actor: CharacterKey = 'Soldier11'
): OwnedCondition => ({ actor, sheet, condition, mindscape: 0, rule })
const effect = (
  { actor, sheet, condition }: OwnedCondition,
  atMs: number,
  durationMs: number,
  value = 1,
  onlyFor?: CharacterKey
): CombatEvent => ({
  type: 'effect',
  atMs,
  actor,
  ...(sheet !== actor && { sheet }),
  condition,
  value,
  durationMs,
  ...(onlyFor && { onlyFor }),
})
const hit = (atMs: number): CombatEvent => ({
  type: 'hit',
  atMs,
  owner: 'Soldier11',
  formula: {
    sheet: 'Soldier11',
    name: 'BasicAttackFireSuppression_0',
    dim: 'standardDmg',
  },
})

/** @param matters What a hit deals in a state */
function timeline(
  conditions: OwnedCondition[],
  events: CombatEvent[],
  matters: (state: CombatState, hit: CombatHit) => number,
  energy = 100
) {
  const on = (state: CombatState, name: string) =>
    state.effects.some((e) => e.condition === name)
  const replay = (trial: Parameters<typeof replayCombat>[1]) => ({
    ...replayCombat(members, trial, {
      validateEffect: () => {},
      evaluate: (hit, state) => ({ damage: matters(state, hit) }),
      enerRegen: (_, state) => (on(state, 'charge_consumed') ? 2 : 1),
    }),
    held: [],
  })
  const trial = {
    active: 'Soldier11' as const,
    durationMs: 10000,
    resources: [
      {
        owner: 'Soldier11' as const,
        key: 'energy',
        initial: energy,
        cap: 120,
        perSecond: 'enerRegen' as const,
      },
    ],
    events: [...events].sort((a, b) => a.atMs - b.atMs),
  }
  const result = replay(trial)
  return effectTimeline(
    { conditions: () => conditions, replay } as unknown as Parameters<
      typeof effectTimeline
    >[0],
    trial,
    { ...result }
  )
}
const levelOf = ({ effects }: CombatState, name: string) =>
  effects.find((e) => e.condition === name)?.value ?? 0
const stacks = condition('hit_basic_dash_dodge', 'TheBrimstone')

it('joins renewals, and cuts stacks where the next ones replace them', () => {
  const found = timeline(
    [stacks],
    [
      effect(stacks, 1000, 1001),
      effect(stacks, 2000, 3000, 2),
      effect(stacks, 4000, 3000, 2),
      // Goes on after the end of the fight
      effect(stacks, 9000, 5000, 3),
      hit(3000),
    ],
    (state) => 100 + levelOf(state, stacks.condition)
  )
  expect(found).toEqual([
    {
      actor: 'Soldier11',
      sheet: 'TheBrimstone',
      condition: 'hit_basic_dash_dodge',
      max: 3,
      periods: [
        { atMs: 1000, endMs: 2000, value: 1 },
        { atMs: 2000, endMs: 7000, value: 2 },
        { atMs: 9000, endMs: 10000, value: 3 },
      ],
      damage: 2,
      raises: [],
    },
  ])
})

it('leaves out what changed nothing', () => {
  const useless = condition('m2_stacks')
  const regen = condition('charge_consumed')
  const needed = condition('hitting_burning_enemy', 'InfernoMetal')
  const all = [useless, regen, needed]
  const found = timeline(
    all,
    [
      ...all.map((c) => effect(c, 0, 5000)),
      // Costs more than there is without the Energy Regen
      {
        type: 'action',
        atMs: 4000,
        actor: 'Soldier11',
        key: 'ex',
        costs: { energy: 6 },
      },
      hit(4500),
    ],
    (state) => {
      // Like Jane's Onslaught, which only exists in Passion
      if (!levelOf(state, needed.condition)) throw new Error('Unavailable')
      return 100
    },
    0
  )
  expect(
    found.map(({ condition, damage, raises }) => [condition, damage, raises])
  ).toEqual([
    ['charge_consumed', 0, ['energy']],
    ['hitting_burning_enemy', 100, []],
  ])
})

it('only loses the attacks that need the effect', () => {
  const needed = condition('charge_consumed')
  const onslaught = (atMs: number) => {
    const event = hit(atMs)
    if (event.type !== 'hit') throw new Error('Expected a hit')
    const formula = { ...event.formula, name: 'BasicAttackFireSuppression_1' }
    return { ...event, formula }
  }
  const [found] = timeline(
    [needed],
    [
      effect(needed, 0, 5000),
      hit(1000),
      onslaught(2000),
      hit(3000),
      onslaught(4000),
      hit(6000),
    ],
    (state, { formula }) => {
      const isOn = levelOf(state, needed.condition)
      if (formula.name === 'BasicAttackFireSuppression_0')
        return isOn ? 110 : 100
      if (!isOn) throw new Error('Unavailable')
      return 1000
    }
  )
  expect(found.damage).toBe(2 * 1000 + 2 * 10)
})

it('has a row for each member and choice', () => {
  const flavor = condition('flavorMatch', 'Yuzuha', 'Yuzuha')
  const found = timeline(
    [stacks, flavor],
    [
      effect(stacks, 0, 4000, 1, 'Soldier11'),
      effect(stacks, 2000, 4000, 1, 'Yuzuha'),
      effect(flavor, 0, 3000, 1),
      effect(flavor, 3000, 3000, 2),
      hit(1000),
    ],
    ({ effects }) => effects.length
  )
  expect(
    found.map(({ onlyFor, choice, max, periods }) => [
      onlyFor ?? choice,
      max,
      ...periods.map(({ atMs, endMs, value }) => `${atMs}-${endMs} ${value}`),
    ])
  ).toEqual([
    ['Soldier11', 3, '0-4000 1'],
    ['Yuzuha', 3, '2000-6000 1'],
    [1, 1, '0-3000 1'],
    [2, 1, '3000-6000 1'],
  ])
})

it('counts what Anomalies and Embermark keep from attacks with the buff', async () => {
  const keys = ['Jane', 'Sunbringer', 'Yuzuha'] as const
  await loadFormulaSheets([...keys], [])
  const replayer = squadReplayer(
    squadEntries(keys.map((key) => ({ key }))),
    zzzCalculatorWithEntries
  )
  const wish: ScheduledEvent = {
    type: 'effect',
    atMs: 0,
    actor: 'Yuzuha',
    condition: 'tanuki_wish',
    value: 1,
    durationMs: 1500,
  }
  const attack = (atMs: number, owner: CharacterKey, row: string) => ({
    type: 'hit' as const,
    atMs,
    owner,
    formula: damageRef(owner, row),
  })
  const dance = 'BasicAttackDancingBlades_0'
  const rotation: Rotation = {
    active: 'Jane',
    durationMs: 10000,
    enemy: {
      daze: 1e9,
      stunMs: 5000,
      buildup: { physical: [1, 1e9], wind: [1e9], other: [1e9] },
      chainAttacks: 1,
      attackEveryMs: 20000,
      parryEveryMs: 20000,
    },
    actions: {},
    steps: [],
    events: [
      wish,
      attack(500, 'Sunbringer', 'UltimateThisWishShallReshapeTheWorld_0'),
      attack(1000, 'Jane', dance),
      // The bar is full, so this only inflicts the Assault.
      { ...attack(4000, 'Jane', dance), heavy: true },
    ],
  }
  const result = replayRotation(replayer, rotation)
  const plain = replayRotation(replayer, {
    ...rotation,
    events: rotation.events!.filter((e) => e !== wish),
  })
  // Both come after the buff has ended.
  const gained = (name: string) => {
    const [a, b] = [result, plain].map(
      ({ ledger }) =>
        ledger.find(
          ({ event }) => event.type === 'hit' && event.formula.name === name
        )!
    )
    expect(a.event.atMs).toBeGreaterThan(1500)
    return a.hit!.damage - b.hit!.damage
  }
  expect(gained('anomalyDmgInst')).toBeGreaterThan(0)
  expect(gained('core_emberburst')).toBeGreaterThan(0)

  const [found, ...others] = effectTimeline(replayer, rotation, result)
  expect(others).toEqual([])
  expect(found).toMatchObject({
    condition: 'tanuki_wish',
    raises: ['buildup'],
  })
  expect(found.damage).toBeCloseTo(result.damage - plain.damage, 4)
})
