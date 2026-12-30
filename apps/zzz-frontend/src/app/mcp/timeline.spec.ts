import { SandboxStorage } from '@zenless-companion/common/database'
import {
  allDiscSlotKeys,
  discSlotToMainStatKeys,
} from '@zenless-companion/zzz/consts'
import { initialWengine, ZzzDatabase } from '@zenless-companion/zzz/db'
import { getConditional, own } from '@zenless-companion/zzz/formula'
import * as validation from '@zenless-companion/zzz/formula/validation'
import { agentValue, calculateSetup } from '@zenless-companion/zzz/formula-ui'
import { expect, it, vi } from 'vitest'
import { SolverWorker } from '../../../../../tools/testing/SolverWorker'
import type { Comparison } from './loadouts'
import { query } from './query'
import { prepareSquad } from './squadSetup'

const ye = 'YeShunguang'
const sunna = { actor: 'Sunna', type: 'activate', at: 0 } as const
const zhao = { actor: 'Zhao', type: 'activate', at: 0 } as const
const verdict = { actor: ye, type: 'activate', at: 0 } as const
const entry = { ...verdict, type: 'enterVerdict', stunMultiplier: 150 } as const
const hit = { actor: ye, type: 'hit', at: 0 } as const
function fixture() {
  const db = new ZzzDatabase(1, new SandboxStorage(), validation)
  for (const key of [ye, 'Sunna', 'Anby', 'Zhao', 'Lucia'] as const) {
    db.chars.getOrCreate(key)
    db.teams.getOrCreate(key)
  }
  db.teams.setTargetHit(ye, {
    sheet: ye,
    name: 'BasicAttackEnlightenedMindSplittingCurrents_0',
    dim: 'standardDmg',
  })
  return db
}
it('carries one entry across enemy states and teammates and gives alternatives independent histories', async () => {
  const db = fixture()
  const before = db.snapshot()
  const spec = {
    target: ye,
    teammates: ['Sunna'],
    preset: 'off',
    timeline: { at: 1, events: [sunna, verdict, entry, hit] },
  }
  const report = (await query(db, 'compare_squads', {
    squads: [
      {
        ...spec,
        alternatives: [
          {
            timeline: {
              at: 1,
              events: [sunna, hit, verdict, { ...entry, stunMultiplier: 180 }],
            },
          },
          {
            timeline: {
              at: 1,
              events: [
                sunna,
                verdict,
                entry,
                hit,
                { ...verdict, type: 'leaveVerdict' },
              ],
            },
          },
          { timeline: { at: 1, events: [] } },
        ],
      },
    ],
  })) as Comparison
  const row = report.plan!.squads[0]
  expect(row.assumptions.combat.derived?.some((c) => c.equipment)).toBe(false)
  expect(row.assumptions.combat.timeline).toMatchObject({
    counterpoint: true,
    entry: { counterpointActive: false },
  })
  expect(row.teammateTargets[0].assumptions.combat.timeline).toEqual(
    row.assumptions.combat.timeline
  )
  expect(
    row.alternatives[0].assumptions.combat.timeline?.entry?.counterpointActive
  ).toBe(true)
  expect(row.alternatives[0].assumptionChanges).toContain('timeline')
  for (const t of row.alternatives[0].trials)
    expect(t.versusPrimary).toBeCloseTo(20)
  const [outside, stunned] = row.alternatives[1].trials
  expect(row.trials[1].before.switchEffects).toMatchObject([
    {
      condition: 'daydreamersCounterpoint',
      history: 'timeline',
      eligible: true,
      requested: true,
      unlocked: true,
      delta: 0,
    },
  ])
  expect(stunned.before.switchEffects![0].delta).toBeGreaterThan(0)
  expect(outside.versusPrimary).toBeCloseTo(-100 / 3)
  expect(stunned.versusPrimary).toBeCloseTo(20)
  expect(row.alternatives[2].assumptions.combat.timeline?.entry).toBeUndefined()
  const upgrades = await query(db, 'analyze_upgrades', { squads: [spec] })
  expect(upgrades).toMatchObject({
    analyses: [
      {
        hypothetical: true,
        combat: { timeline: { entry: { stunMultiplier: 150 } } },
      },
    ],
  })
  expect(db.snapshot()).toEqual(before)
})
it('keeps Zhao’s ATK during the tail, retains the other Veil and clears stale gear triggers', async () => {
  const db = fixture()
  db.wengines.new({ ...initialWengine('Thoughtbop'), location: 'Sunna' })
  db.teams.setConditional(
    'Anby',
    'Thoughtbop',
    'physExSpecialUsed',
    'Sunna',
    null,
    2
  )
  const before = db.snapshot()
  async function trial(at: number) {
    const setup = await prepareSquad(db, {
      target: 'Anby',
      teammates: ['Sunna', 'Zhao'],
      preset: 'saved',
      timeline: { at, events: [zhao, { ...sunna, at: 15 }] },
    })
    const { calc } = calculateSetup(setup)
    expect(
      setup.squad.settings.conditionals.some(
        (c) => c.condKey === 'physExSpecialUsed' && c.condValue
      )
    ).toBe(false)
    for (const c of setup.combat.derived!)
      expect(getConditional(c.equipment ?? c.agent, c.name)).toBeDefined()
    return {
      atk: agentValue(calc, 'Anby', own.final.atk),
      hp: agentValue(calc, 'Anby', own.final.hp),
    }
  }
  const both = await trial(39)
  const tail = await trial(40)
  expect(both.atk).toBe(tail.atk)
  expect(both.hp).toBeGreaterThan(tail.hp)
  expect(tail.atk - (await trial(50)).atk).toBeCloseTo(1000)
  expect((await trial(50)).atk - (await trial(55)).atk).toBeCloseTo(50)
  expect(db.snapshot()).toEqual(before)
})
it('applies timed W-Engine effects only to the triggering actor, including extension and expiry', async () => {
  const db = fixture()
  db.wengines.new({ ...initialWengine('DreamlitHearth'), location: 'Lucia' })
  const read = async (at: number, extend: boolean) => {
    const setup = await prepareSquad(db, {
      target: 'Anby',
      teammates: ['Lucia', 'Zhao'],
      preset: 'off',
      timeline: {
        at,
        events: extend
          ? [zhao, { actor: 'Lucia', type: 'extend', at: 10 }]
          : [zhao],
      },
    })
    const { calc } = calculateSetup(setup)
    return agentValue(calc, 'Anby', own.final.hp)
  }
  expect(await read(10, true)).toBeGreaterThan(await read(10, false))
  expect(await read(55, true)).toBe(await read(10, false))
})
it('uses the same timeline for Disc Search and the calculator', async () => {
  const db = fixture()
  db.wengines.new({ ...initialWengine('CloudcleaveRadiance'), location: ye })
  for (const slotKey of allDiscSlotKeys)
    db.discs.new({
      slotKey,
      setKey: 'WhiteWaterBallad',
      mainStatKey: discSlotToMainStatKeys[slotKey][0],
      rarity: 'S',
      level: 0,
      location: ye,
      substats: [],
      lock: false,
      trash: false,
    })
  const spec = {
    target: 'YeShunguang' as const,
    teammates: ['Sunna' as const],
    timeline: { at: 1, events: [verdict, entry] },
  }
  const setup = await prepareSquad(db, spec)
  const { value } = calculateSetup(setup)
  const before = db.snapshot()
  vi.stubGlobal('Worker', SolverWorker)
  try {
    const result = await query(db, 'search_builds', {
      agent: ye,
      squad: spec,
      filters: 'inventory',
      borrowing: 'none',
      limit: 1,
    })
    expect(result).toMatchObject({
      complete: true,
      combat: { timeline: { entry: { stunMultiplier: 150 } } },
      baseline: { value },
      builds: [{ value }],
    })
  } finally {
    vi.unstubAllGlobals()
  }
  expect(db.snapshot()).toEqual(before)
}, 30000)
it('rejects contradictions and invalid entries without changing the saved setup', async () => {
  const db = fixture()
  const before = db.snapshot()
  const trial = (event: object, conditions?: object[]) =>
    query(db, 'compare_squads', {
      squads: [
        {
          target: ye,
          teammates: ['Sunna'],
          timeline: { at: 3, events: [verdict, event] },
          conditions,
        },
      ],
    })
  await expect(
    trial(entry, [{ agent: ye, name: 'verdictEntry', value: 150 }])
  ).rejects.toThrow(/timeline already controls/)
  await expect(trial({ ...entry, stunMultiplier: 99 })).rejects.toThrow()
  await expect(trial({ ...entry, at: 5 })).rejects.toThrow()
  await expect(trial(zhao)).rejects.toThrow(/squad/)
  expect(db.snapshot()).toEqual(before)
})

it('reports a requested Counterpoint that fails the lineup requirement', async () => {
  const db = fixture()
  const plan = (
    (await query(db, 'compare_squads', {
      squads: [
        {
          target: 'Anby',
          teammates: ['Sunna'],
          preset: 'off',
          conditions: [
            { agent: 'Sunna', name: 'daydreamersCounterpoint', value: 1 },
          ],
        },
      ],
    })) as Comparison
  ).plan!
  for (const trial of plan.squads[0].trials)
    expect(trial.before.switchEffects).toMatchObject([
      {
        requested: true,
        eligible: false,
        unlocked: true,
        delta: 0,
        history: 'unverified',
      },
    ])
})

it('derives opening, established and expired Sunna windows from the same clock, including saved overrides', async () => {
  const db = fixture()
  db.chars.set('Sunna', { mindscape: 6 })
  for (const name of ['focusedCreation', 'afterUltimate', 'catsGazeStacks'])
    db.teams.setConditional(ye, 'Sunna', name, 'Sunna', null, 1)
  const before = db.snapshot()
  const opening = [{ ...sunna, type: 'bubblegumBarrage' }] as const
  const established = [
    ...opening,
    { ...sunna, type: 'photography', at: 1 },
    { ...sunna, at: 1 },
    { ...sunna, type: 'applyGaze', at: 2 },
    { ...hit, type: 'stunStart', at: 3 },
    { ...hit, type: 'gazeHeavyHit', at: 4 },
    { ...hit, type: 'gazeDamage', at: 4 },
    { ...sunna, type: 'sunnaUltimate', at: 5 },
  ] as const
  const read = async (
    at: number,
    events: typeof opening | typeof established
  ) => {
    const setup = await prepareSquad(db, {
      target: ye,
      teammates: ['Sunna'],
      preset: 'saved',
      timeline: { at, events: [...events] },
    })
    return setup.squad.settings.conditionals
      .filter((c) => c.sheet === 'Sunna' && c.condValue)
      .map((c) => c.condKey)
      .sort()
  }
  expect(await read(0, opening)).toEqual([
    'angelicChordination',
    'focusedCreation',
  ])
  expect(await read(9, established)).toEqual([
    'afterUltimate',
    'angelicChordination',
    'catsGazeStacks',
    'daydreamersCounterpoint',
    'etherVeil',
  ])
  expect(await read(41, established)).toEqual([
    'afterUltimate',
    'catsGazeStacks',
    'daydreamersCounterpoint',
  ])
  expect(await read(65, established)).toEqual([])
  await expect(
    prepareSquad(db, {
      target: ye,
      teammates: ['Sunna'],
      timeline: { at: 0, events: [] },
      conditions: [{ agent: 'Sunna', name: 'catsGazeStacks', value: 1 }],
    })
  ).rejects.toThrow(/timeline already controls/)
  expect(db.snapshot()).toEqual(before)
})
it('shares Gaze credits across target rows and rejects insufficient multi-hit budgets before a search or upgrade', async () => {
  const db = fixture()
  const gaze = (sheet: 'Soldier11' | 'Piper') =>
    ({ sheet, name: 'catsGaze', dim: 'standardDmg' }) as const
  for (const key of ['Soldier11', 'Piper'] as const) {
    db.chars.getOrCreate(key)
    db.teams.getOrCreate(key)
    db.teams.setTeammate(key, 'Sunna', 0)
    db.teams.setTargetHit(key, gaze(key))
  }
  const spec = {
    target: 'Soldier11',
    teammates: ['Sunna', 'Piper'],
    timeline: {
      at: 2,
      events: [
        { ...sunna, type: 'applyGaze' },
        { ...sunna, type: 'stunStart' },
        { type: 'gazeHeavyHit', actor: 'Soldier11', at: 1 },
        { type: 'gazeHeavyHit', actor: 'Piper', at: 2 },
      ],
    },
  }
  const before = db.snapshot()
  const result = (await query(db, 'compare_squads', {
    squads: [spec],
  })) as Comparison
  const row = result.plan!.squads[0]
  expect(row.trials[0].before.value).toBeGreaterThan(0)
  expect(row.trials[0].before.gazeAssumptions).toMatch(/unverified/)
  expect(row.teammateTargets[1].trials[0].before).toMatchObject({
    value: null,
    availableHits: [false],
  })
  expect(row.teammateTargets[1].assumptions.combat.gazeShortfall).toMatch(
    /Piper.*credits 0/
  )
  expect(db.snapshot()).toEqual(before)
  db.teams.setTargetHits('Soldier11', [
    { ref: gaze('Soldier11'), count: 2 },
    {
      ref: {
        sheet: 'Soldier11',
        name: 'BasicAttackWarmupSparks_0',
        dim: 'standardDmg',
      },
      count: 1,
    },
  ])
  const multi = db.snapshot()
  await expect(
    query(db, 'analyze_upgrades', { squads: [spec] })
  ).rejects.toThrow(/requires 2.*credits 1/)
  await expect(
    query(db, 'search_builds', { agent: 'Soldier11', squad: spec })
  ).rejects.toThrow(/requires 2.*credits 1/)
  expect(db.snapshot()).toEqual(multi)
})
