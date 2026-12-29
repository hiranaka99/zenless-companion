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
import { findReplacement } from './replacement'

afterEach(() => {
  vi.unstubAllGlobals()
})

async function inventory() {
  vi.stubGlobal('Worker', SolverWorker)
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.chars.getOrCreate('Anby')
  db.teams.getOrCreate('Anby')
  const ref = { sheet: 'stat', name: 'pen', dim: 'final' } as const
  db.teams.setTargetHit('Anby', ref)
  const engine = db.wengines.new({
    ...initialWengine('DemaraBatteryMarkII'),
    location: 'Anby',
  })
  const ids = allDiscSlotKeys.map((slotKey) =>
    db.discs.new({
      slotKey,
      rarity: 'S',
      level: 15,
      mainStatKey:
        slotKey === '4' ? 'atk_' : discSlotToMainStatKeys[slotKey][0],
      setKey: slotKey <= '4' ? 'AstralVoice' : 'SwingJazz',
      location: 'Anby',
      lock: false,
      trash: false,
      substats:
        slotKey === '4'
          ? [
              { key: 'pen', upgrades: 3 },
              { key: 'hp', upgrades: 2 },
              { key: 'def', upgrades: 2 },
              { key: 'atk', upgrades: 2 },
            ]
          : [],
    })
  )
  const minimum = (await calculateAgent(db, 'Anby'))!.value!
  const original = db.discs.get(ids[3])!
  db.discs.remove(ids[3])
  const goal = {
    ...hitGoalSetup(db, 'Anby', ref),
    minimum,
    filters: {
      ...initialOptConfig(),
      levelLow: 15,
      setFilter4: ['AstralVoice' as const],
      setFilter2: ['SwingJazz' as const],
      slot4: ['atk_' as const],
    },
  }
  const run = () => findReplacement(db, goal, new AbortController().signal)
  return { db, goal, engine, ids, original, run }
}

it('reproduces an exact minimum with the least concentrated legal rolls and leaves the exported account untouched', async () => {
  const { db, goal, engine, run } = await inventory()
  const before = structuredClone(db.exportZOOD())
  const result = await run()
  expect(db.exportZOOD()).toEqual(before)
  expect(result).toMatchObject({
    examples: [
      {
        disc: {
          slotKey: '4',
          setKey: 'AstralVoice',
          mainStatKey: 'atk_',
          level: 15,
          rarity: 'S',
        },
        peak: 3,
        useful: ['pen'],
        value: goal.minimum,
        gap: 0,
        wengine: { id: engine },
      },
    ],
  })
  const { disc, companions, value } = result!.examples[0]
  expect(companions.map((d) => d.slotKey)).toEqual(['1', '2', '3', '5', '6'])
  expect(disc).not.toHaveProperty('id')
  expect(new Set(disc.substats.map((s) => s.key)).size).toBe(4)
  expect(disc.substats.some((s) => s.key === disc.mainStatKey)).toBe(false)
  expect(disc.substats.reduce((n, s) => n + s.upgrades, 0)).toBe(9)
  db.discs.new({ ...disc, location: 'Anby' })
  expect((await calculateAgent(db, 'Anby'))!.value).toBe(value)
})

it('ranks the closest improvements above a free swap and withdraws the examples when that swap suffices', async () => {
  const { db, goal, original, run } = await inventory()
  const owned = goal.minimum
  db.discs.new({ ...original, location: '' })
  goal.minimum = 1e6
  const result = await run()
  // The spare contributes three rolls. Keep it and add six on any other slot.
  expect(result).toMatchObject({ baseline: owned, reason: 'examples' })
  expect(result!.examples.map(({ value }) => value)).toEqual([
    owned * 3,
    owned * 3,
    owned * 3,
    owned * 3,
    owned * 3,
    owned * 2,
  ])
  expect(result!.examples[0].gap).toBe(goal.minimum - owned * 3)
  goal.minimum = owned
  expect(await run()).toMatchObject({ reason: 'owned', examples: [] })
})

it('distinguishes blocked inputs and stat limits from tested builds that fail to improve', async () => {
  const { db, goal, ids, run } = await inventory()
  goal.filters.levelHigh = 12
  goal.filters.levelLow = 0
  expect(await run()).toMatchObject({ reason: 'blocked', examples: [] })
  goal.filters.levelHigh = 15
  goal.filters.slot4 = []
  expect(await run()).toMatchObject({ reason: 'blocked', examples: [] })
  goal.filters.slot4 = ['atk_']
  db.chars.getOrCreate('Billy')
  db.charMeta.set('Billy', { keepGear: true })
  db.discs.set(ids[2], { location: 'Billy' })
  goal.filters.useEquipped = true
  expect(await run()).toMatchObject({ reason: 'blocked', examples: [] })
  db.charMeta.set('Billy', { keepGear: false })
  goal.filters.statFilters.push({
    tag: { q: 'atk', qt: 'initial' },
    isMax: true,
    disabled: false,
    value: 1,
  })
  expect(await run()).toMatchObject({ reason: 'limits', examples: [] })
  goal.filters.statFilters = []
  const result = await run()
  expect(
    result!.examples[0].companions.find((d) => d.slotKey === '3')?.location
  ).toBe('Billy')
})

it('recalculates examples with the planned Agent and engine copy and stops when the plan alone suffices', async () => {
  const { db, goal, engine } = await inventory()
  const ref = { sheet: 'stat', name: 'atk', dim: 'final' } as const
  db.teams.setTargetHit('Anby', ref)
  const upgraded = (await calculateAgent(db, 'Anby'))!.value!
  const plan = {
    ...db.chars.get('Anby')!,
    agent: 'Anby' as const,
    wengine: db.wengines.get(engine)!,
  }
  db.chars.set('Anby', { level: 20, promotion: 1 })
  db.wengines.set(engine, { level: 20, modification: 1 })
  db.plans.put(plan)
  const run = (minimum: number) =>
    findReplacement(
      db,
      { ...hitGoalSetup(db, 'Anby', ref), filters: goal.filters, minimum },
      new AbortController().signal
    )
  const before = structuredClone(db.exportZOOD())
  expect(await run(upgraded)).toMatchObject({
    reason: 'planned',
    baseline: upgraded,
    examples: [],
  })
  const result = await run(1e6)
  expect(result).toMatchObject({
    projected: true,
    baseline: upgraded,
    examples: [{ wengine: { id: engine, level: plan.wengine.level } }],
  })
  expect(db.exportZOOD()).toEqual(before)
  db.chars.set('Anby', {
    level: plan.level,
    promotion: plan.promotion,
    core: plan.core,
  })
  db.wengines.set(engine, {
    level: plan.wengine.level,
    modification: plan.wengine.modification,
  })
  db.discs.new({ ...result!.examples[0].disc, location: 'Anby' })
  expect((await calculateAgent(db, 'Anby'))!.value).toBe(
    result!.examples[0].value
  )
})

it('reports the bounded scope when no replacement beats the worn set', async () => {
  const { db, goal, original, run } = await inventory()
  db.discs.new(original)
  for (const disc of db.discs.values) {
    db.discs.set(disc.id, {
      substats: [
        { key: 'pen', upgrades: 6 },
        { key: 'crit_', upgrades: 1 },
        { key: 'crit_dmg_', upgrades: 1 },
        { key: 'anomProf', upgrades: 1 },
      ],
    })
  }
  goal.minimum = 1e6
  // The other five pieces force the set. Slots 1–4 have one main stat
  // each, slot 5 has ten, and slot 6 has six in the 3.4 main-stat table.
  expect(await run()).toMatchObject({
    reason: 'none',
    profiles: 20,
    examples: [],
  })
})
