import '../data/testCalculator'
import { readdirSync } from 'node:fs'
import {
  type CharacterKey,
  isCharacterKey,
} from '@zenless-companion/zzz/consts'
import {
  conditionalEntries,
  loadAgentActions,
  loadFormulaSheets,
  replaySquadRotation,
  squadRotation,
  zzzCalculatorWithEntries,
} from '..'
import { squadEntries } from '../data/char/testSquad'
import recordedAgents from './actions/recordedAgents_gen.json'
import { type AgentActions, actionKind } from './agentActions'
import { compileRotation, type Timing } from './rotation'

const ordered = (t: Timing | undefined) =>
  t === undefined || typeof t === 'number' || (t.min <= t.ms && t.ms <= t.max)

it.each(
  recordedAgents.flatMap((key) =>
    [0, 6].map((mindscape) => ({ key, mindscape }))
  )
)('has playable recordings of $key M$mindscape', async ({ key, mindscape }) => {
  if (!isCharacterKey(key)) throw new Error(key)
  const recorded = (await loadAgentActions(key, mindscape))!
  const names = Object.keys(recorded.actions)
  expect(names.length).toBeGreaterThan(0)
  // Every row resolves, and the timings compile.
  const { rotation } = squadRotation({
    squad: [{ key, actions: recorded }],
    steps: names.map((name) => ({ action: `${key}.${name}` })),
    resources: 'ignore',
  })
  expect(() => compileRotation(rotation)).not.toThrow()
  for (const { durationMs, swapMs, hits, runs, steady } of Object.values(
    recorded.actions
  )) {
    expect(
      [durationMs, swapMs, ...hits.map((h) => h.atMs)].every(ordered)
    ).toBe(true)
    for (const { share } of hits) {
      expect(share).toBeGreaterThan(0)
      expect(share).toBeLessThanOrEqual(1)
    }
    expect(steady).toBeLessThanOrEqual(1)
    expect(runs.every((i) => recorded.runs[i])).toBe(true)
  }
})

it('lists every recorded Agent, and has nothing for the others', async () => {
  const files = readdirSync(`${__dirname}/actions`)
  expect(files.sort()).toEqual(
    [...recordedAgents, 'recordedAgents'].map((k) => `${k}_gen.json`).sort()
  )
  expect(await loadAgentActions('Caesar', 0)).toBeUndefined()
})

it.each([
  // Two more Giant Windstorms after hers
  ['Roxy', 6, 'SpecialAttackForgiveMeForNotSeeingYouOff', 'EyeOfTheStorm_2'],
  ['Harumasa', 1, 'BasicAttackHaOtoNoYa', 'BasicAttackHaOtoNoYa_0'],
] as const)(
  'gives %s the extra hits of Mindscape %i',
  async (key, mindscape, action, row) => {
    const at = async (m: number) => (await loadAgentActions(key, m))!
    const shareOf = ({ actions }: AgentActions) =>
      actions[action].hits.reduce(
        (sum, { formula, share, chance = 1 }) =>
          sum +
          (formula === row
            ? share * (typeof chance === 'number' ? chance : chance[0])
            : 0),
        0
      )
    const [without, below, from] = await Promise.all(
      [0, mindscape - 1, mindscape].map(at)
    )
    expect(below).toEqual(without)
    expect(shareOf(from)).toBeGreaterThan(1.3 * shareOf(without))
    // Everything else is learned from all fights.
    expect(from.visits).toBe(without.visits)
    expect(from.actions).toEqual({
      ...without.actions,
      ...Object.fromEntries(
        Object.entries(from.actions).filter(
          ([name, a]) => a !== without.actions[name]
        )
      ),
    })
    expect(Object.keys(from.actions)).toEqual(Object.keys(without.actions))
  }
)

it('has the Giant Windstorms of Mindscape 6 that follow no action of Roxy', async () => {
  const rate = async (mindscape: number) =>
    (await loadAgentActions('Roxy', mindscape))!.background
      .filter((b) => b.formula === 'EyeOfTheStorm_2' && !b.stunned)
      .reduce((sum, b) => sum + b.share / b.everyMs, 0)
  expect(await rate(6)).toBeGreaterThan(5 * (await rate(0)))
})

// The search would press them for free, on top of what they deal anyway.
it.each([
  ['Yuzuha', 'BasicAttackSugarburstSparkles', 1],
  ['JuFufu', 'ChainAttackSuppressingTigerCauldron', 1],
  ['Norma', 'SpecialAttackTargetPractice', 0.1],
] as const)(
  "%s's %s only attacks without the player",
  async (key, name, share) => {
    const { actions, background, visits } = (await loadAgentActions(key, 0))!
    expect(actions[name]?.hits ?? []).toEqual([])
    if (!actions[name])
      expect(visits.flatMap((v) => v.actions)).not.toContain(name)
    const streams = background.filter((b) => b.formula === `${name}_0`)
    expect(streams.some((b) => b.stunned)).toBe(true)
    expect(streams.some((b) => !b.stunned)).toBe(true)
    for (const stream of streams)
      expect(stream.share).toBeLessThanOrEqual(share)
  }
)

it('reads the kind of an action from its name', () => {
  expect(actionKind('EXSpecialAttackHomeRun')).toBe('exSpecial')
  expect(actionKind('SpecialAttackSolidHit')).toBe('special')
  expect(actionKind('AssistFollowUpScoredARun')).toBe('assistFollowUp')
  expect(actionKind('Unknown')).toBeUndefined()
})

// Made-up timings for real rows
const actions: AgentActions = {
  runs: ['recording'],
  actions: {
    EXSpecialAttackHomeRunLineDrive: {
      name: 'EX',
      durationMs: 1000,
      costs: { energy: 60 },
      hits: [
        {
          atMs: 200,
          formula: 'EXSpecialAttackHomeRun_0',
          share: 1,
          decibels: 50,
        },
      ],
      casts: 5,
      perMinute: 6,
      steady: 1,
      runs: [0],
    },
    BasicAttackLadysBat1stHit: {
      name: 'Basic',
      durationMs: { ms: 500, min: 400, max: 600 },
      unknownCosts: true,
      hits: [
        { atMs: 100, formula: 'BasicAttackLadysBat_0', share: 0.5, energy: 30 },
        {
          atMs: 450,
          formula: 'BasicAttackLadysBat_0',
          share: 0.5,
          whileActing: true,
        },
      ],
      casts: 5,
      perMinute: 6,
      steady: 0.5,
      runs: [0],
    },
  },
  background: [
    {
      formula: 'GuardBoarsSpinningSwing_0',
      stunned: false,
      everyMs: 1000,
      share: 0.5,
    },
  ],
  visits: [],
}
const lucy = { key: 'Lucy' as CharacterKey, actions }
const exStep = { action: 'Lucy.EXSpecialAttackHomeRunLineDrive' }
const basicStep = { action: 'Lucy.BasicAttackLadysBat1stHit' }

it('builds a rotation and says what it cannot know', () => {
  const { rotation, unsteady, unknownCosts } = squadRotation({
    squad: [lucy],
    steps: [exStep, { ...basicStep, forMs: 300 }, basicStep],
    events: [{ type: 'stun', atMs: 900, durationMs: 200 }],
  })
  expect(unsteady).toEqual([basicStep.action])
  expect(unknownCosts).toEqual([basicStep.action])
  expect(rotation.resources?.map((r) => r.key)).toEqual(['energy', 'decibels'])
  const { trial } = compileRotation(rotation)
  expect(
    trial.events.flatMap((e) =>
      e.type === 'hit' ? [`${e.atMs} ${e.formula.name} ${!!e.automatic}`] : []
    )
  ).toEqual([
    '200 EXSpecialAttackHomeRun_0 false',
    // The boars stay silent at 1000, during the Stun. The cut action loses its
    // second hit.
    '1100 BasicAttackLadysBat_0 false',
    '1400 BasicAttackLadysBat_0 false',
    '1750 BasicAttackLadysBat_0 false',
  ])
  expect(() =>
    squadRotation({ squad: [lucy], steps: [{ action: 'Lucy.Unknown' }] })
  ).toThrow('No recording of this action: Lucy.Unknown')
})

describe('with real builds', () => {
  const squad = async (cheerOn: number) => {
    await loadFormulaSheets(['Lucy'], ['KaboomTheCannon'], [], [])
    return zzzCalculatorWithEntries([
      ...squadEntries([{ key: 'Lucy' }]),
      conditionalEntries('Lucy', 'Lucy', null)('cheerOn', cheerOn),
    ])
  }

  it('stops at an action that the squad cannot afford', async () => {
    const calc = await squad(0)
    const { rotation } = squadRotation({ squad: [lucy], steps: [exStep] })
    expect(replaySquadRotation(calc, rotation)).toMatchObject({
      status: 'partial',
      failure: { reason: expect.stringContaining('Insufficient energy') },
      failedStep: { index: 0 },
    })
    const free = squadRotation({
      squad: [lucy],
      steps: [exStep],
      resources: 'ignore',
    })
    expect(replaySquadRotation(calc, free.rotation).status).toBe('complete')
  })

  it('times effects by rule, whatever the saved toggle says', async () => {
    const { rotation } = squadRotation({
      squad: [lucy],
      steps: [basicStep, exStep],
      resources: 'ignore',
      background: false,
    })
    const on = replaySquadRotation(await squad(1), rotation)
    const off = replaySquadRotation(await squad(0), rotation)
    expect(on.damage).toBeCloseTo(off.damage)
    expect(on.held).toEqual([])
    expect(on.untimed).toEqual([])
    // From the explosion at 700 to the end at 1500
    expect(on.uptime).toMatchObject([{ condition: 'cheerOn', activeMs: 800 }])
    const saved = replaySquadRotation(await squad(1), {
      ...rotation,
      timeEffects: false,
    })
    expect(saved.damage).toBeGreaterThan(on.damage)
    expect(saved.untimed).toBeUndefined()
  })
})
