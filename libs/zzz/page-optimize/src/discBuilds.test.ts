import { createTestSandboxStorage } from '@zenless-companion/common/database'
import {
  allDiscSlotKeys,
  discSlotToMainStatKeys,
} from '@zenless-companion/zzz/consts'
import {
  hitGoalSetup,
  initialOptConfig,
  initialWengine,
  ZzzDatabase,
} from '@zenless-companion/zzz/db'
import * as validation from '@zenless-companion/zzz/formula/validation'
import { calculateAgent } from '@zenless-companion/zzz/formula-ui'
import { afterEach, expect, it, vi } from 'vitest'
import { SolverWorker } from '../../../../tools/testing/SolverWorker'
import { findDiscBuilds } from './discBuilds'
import { findPinnedBuild, prepareGoalSearch } from './goalSearch'

afterEach(() => {
  vi.unstubAllGlobals()
})

async function inventory() {
  vi.stubGlobal('Worker', SolverWorker)
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.chars.getOrCreate('Anby')
  db.teams.getOrCreate('Anby')
  // Same saved hit and sets as the owned-build Search fixture.
  const ref = {
    sheet: 'Anby',
    name: 'BasicAttackTurboVolt_0',
    dim: 'standardDmg',
  } as const
  db.teams.setTargetHit('Anby', ref)
  const wengineId = db.wengines.new({
    ...initialWengine('DemaraBatteryMarkII'),
    location: 'Anby',
  })
  const ids = allDiscSlotKeys.map((slotKey) =>
    db.discs.new({
      slotKey,
      rarity: 'S',
      level: 15,
      mainStatKey: discSlotToMainStatKeys[slotKey][0],
      setKey: slotKey <= '4' ? 'AstralVoice' : 'SwingJazz',
      location: 'Anby',
      lock: false,
      trash: false,
      substats: [],
    })
  )
  const substats = [
    { key: 'atk' as const, upgrades: 2 },
    { key: 'def' as const, upgrades: 2 },
    { key: 'hp_' as const, upgrades: 2 },
    { key: 'def_' as const, upgrades: 2 },
  ]
  const candidate = db.discs.new({
    ...db.discs.get(ids[0])!,
    setKey: 'SwingJazz',
    location: '',
    level: 12,
    substats,
  })
  const alternatives = [1, 3].map((upgrades) =>
    db.discs.new({
      ...db.discs.get(ids[4])!,
      setKey: 'AstralVoice',
      location: '',
      substats: [{ key: 'atk', upgrades }],
    })
  )
  // Equip each legal companion combination for every possible last roll.
  const scores = []
  for (const id of alternatives) {
    db.discs.set(id, { location: 'Anby' })
    const outcomes = []
    for (const roll of substats) {
      db.discs.set(candidate, {
        location: 'Anby',
        level: 15,
        substats: substats.map((s) =>
          s === roll ? { ...s, upgrades: s.upgrades + 1 } : s
        ),
      })
      outcomes.push((await calculateAgent(db, 'Anby'))!.value!)
    }
    scores.push({ id, outcomes })
  }
  db.discs.set(candidate, { location: '', level: 12, substats })
  db.discs.set(ids[0], { location: 'Anby' })
  db.discs.set(ids[4], { location: 'Anby' })
  const goal = {
    ...hitGoalSetup(db, 'Anby', ref),
    minimum: Math.max(...scores.flatMap((s) => s.outcomes)),
    filters: {
      ...initialOptConfig(),
      levelLow: 15,
      useEquipped: true,
      setFilter4: ['AstralVoice' as const],
      setFilter2: ['SwingJazz' as const],
    },
  }
  const run = () => findDiscBuilds(db, goal, new AbortController().signal)
  return { db, goal, candidate, scores, run, wengineId, ids }
}

it('finds the set-completing swap at equality and holds its companions fixed across every roll', async () => {
  const { db, goal, candidate, scores, run, wengineId, ids } = await inventory()
  const before = structuredClone([
    db.discs.values,
    db.wengines.values,
    db.chars.values,
  ])
  const result = await run()
  const winner = scores.find((s) => s.outcomes.includes(goal.minimum))!
  expect(result?.fixed).toMatchObject([
    { disc: { id: candidate }, blocked: 'sets', meetsGoal: false },
  ])
  expect(result?.companions).toMatchObject([
    {
      build: { wengineId, discIds: { 1: candidate, 5: winner.id } },
      upgrade: {
        disc: { id: candidate, level: 12 },
        equipped: { id: ids[0] },
        meetsGoal: true,
        kind: 'rolled',
        goalChance: 0.25,
      },
    },
  ])
  const upgrade = result!.companions[0].upgrade
  if (upgrade.kind !== 'rolled') throw Error('Expected known rolls')
  expect(upgrade.best).toBeCloseTo(goal.minimum, 8)
  expect(upgrade.worst).toBeCloseTo(Math.min(...winner.outcomes), 8)
  expect(upgrade.average).toBeCloseTo(
    winner.outcomes.reduce((a, b) => a + b) / 4,
    8
  )
  expect(upgrade.current).toBeCloseTo(
    (await calculateAgent(db, 'Anby'))!.value!,
    8
  )
  expect([db.discs.values, db.wengines.values, db.chars.values]).toEqual(before)
})

it('reports a tested copy without a usable build when a stat limit blocks every roll', async () => {
  const { goal, run, candidate } = await inventory()
  goal.filters.statFilters.push({
    tag: { q: 'atk', qt: 'initial' },
    value: 1,
    isMax: true,
    disabled: false,
  })
  expect(await run()).toMatchObject({ tested: [candidate], companions: [] })
})

it('keeps a set-completing copy on a bounded shortlist even behind stronger single swaps', async () => {
  const { db, run, candidate, scores } = await inventory()
  const disc = db.discs.get(candidate)!
  for (let i = 0; i < 8; i++)
    db.discs.new({
      ...disc,
      setKey: 'AstralVoice',
      substats: [
        { key: 'atk', upgrades: 5 },
        ...disc.substats.slice(1).map((s) => ({ ...s, upgrades: 1 })),
      ],
    })
  const result = (await run())!
  expect(result.tested.length).toBeLessThan(result.fixed.length)
  expect(result.companions).toContainEqual(
    expect.objectContaining({
      build: expect.objectContaining({
        discIds: expect.objectContaining({ 1: candidate }),
      }),
    })
  )
  db.chars.getOrCreate('Billy')
  db.charMeta.set('Billy', { keepGear: true })
  const winner = scores[1].id
  db.discs.set(winner, { location: 'Billy' })
  const restricted = await run()
  expect(
    restricted?.companions.find((entry) => entry.upgrade.disc.id === candidate)
  ).toMatchObject({
    build: { discIds: { 5: scores[0].id } },
    upgrade: { meetsGoal: false },
  })
})

it('screens out sets that cannot be completed before spending the shortlist on them', async () => {
  const { db, goal, candidate, run } = await inventory()
  goal.filters.setFilter2 = []
  const disc = db.discs.get(candidate)!
  for (let i = 0; i < 6; i++)
    db.discs.new({
      ...disc,
      setKey: 'BranchBladeSong',
      substats: [
        { key: 'atk', upgrades: 5 },
        ...disc.substats.slice(1).map((s) => ({ ...s, upgrades: 1 })),
      ],
    })
  const result = await run()
  expect(result?.tested).toEqual([candidate])
  expect(result?.companions[0].upgrade.meetsGoal).toBe(true)
})

it('withholds an interrupted search instead of treating it as no eligible companion build', async () => {
  const { run, db, goal, candidate } = await inventory()
  vi.stubGlobal(
    'Worker',
    class {
      onmessage!: (event: MessageEvent) => void
      postMessage() {
        const reply = (data: object) =>
          this.onmessage(new MessageEvent('message', { data }))
        reply({
          ty: 'progress',
          total: 2,
          computed: 1,
          remaining: 1,
          failed: 0,
          skipped: 0,
        })
        reply({ ty: 'result', builds: [] })
      }
      terminate() {}
    }
  )
  expect(await run()).toMatchObject({ partial: true })
  const signal = new AbortController().signal
  const prepared = (await prepareGoalSearch(db, goal, signal))!
  expect(
    await findPinnedBuild(db, prepared, db.discs.get(candidate)!, signal, {
      minimum: goal.minimum,
    })
  ).toEqual({ status: 'partial' })
})

it('also reconsiders losing a worn set when rainbow rules make that single swap legal', async () => {
  const { db, goal, candidate, run } = await inventory()
  goal.filters.allowRainbow = true
  goal.filters.setFilter4 = []
  goal.filters.setFilter2 = []
  const disc = db.discs.get(candidate)!
  for (let i = 0; i < 6; i++)
    db.discs.new({
      ...disc,
      setKey: 'AstralVoice',
      substats: [
        { key: 'atk', upgrades: 5 },
        ...disc.substats.slice(1).map((s) => ({ ...s, upgrades: 1 })),
      ],
    })
  const result = await run()
  expect(result?.tested).toContain(candidate)
})

it('recovers the required set for one projected copy and excludes protected companions', async () => {
  const { db, goal, candidate, scores } = await inventory()
  const disc = db.discs.get(candidate)!
  const signal = new AbortController().signal
  async function check() {
    const prepared = (await prepareGoalSearch(db, goal, signal))!
    return findPinnedBuild(db, prepared, disc, signal, {
      minimum: goal.minimum,
    })
  }
  const projected = await check()
  expect(projected).not.toHaveProperty('eligibleNow')
  expect(projected).toMatchObject({
    status: 'done',
    build: { discIds: { 1: candidate, 5: scores[1].id } },
    projection: { kind: 'rolled', goalChance: 0.25, disc: { id: candidate } },
  })
  goal.filters.levelLow = disc.level
  expect(await check()).toMatchObject({ eligibleNow: expect.any(Number) })
  db.chars.getOrCreate('Billy')
  db.charMeta.set('Billy', { keepGear: true })
  db.discs.set(scores[1].id, { location: 'Billy' })
  expect(await check()).toMatchObject({
    status: 'done',
    build: { discIds: { 1: candidate, 5: scores[0].id } },
    projection: { goalChance: 0 },
  })
  goal.filters.statFilters.push({
    tag: { q: 'atk', qt: 'initial' },
    value: 1,
    isMax: true,
    disabled: false,
  })
  expect(await check()).toEqual({ status: 'empty' })
})
