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
import { findOwnedBuilds } from './ownedBuilds'

afterEach(() => {
  vi.unstubAllGlobals()
})

it('matches exhaustive equipped scores at the exact minimum and excludes protected and squad gear', async () => {
  vi.stubGlobal('Worker', SolverWorker)
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  for (const key of ['Anby', 'Billy', 'Ellen'] as const)
    db.chars.getOrCreate(key)
  db.teams.set('Anby', {
    teammates: [{ characterKey: 'Anby' }, { characterKey: 'Billy' }],
  })
  // As in the Turbo Volt fixture in optimizeTestUtils.
  const ref = {
    sheet: 'Anby',
    name: 'BasicAttackTurboVolt_0',
    dim: 'standardDmg',
  } as const
  db.teams.setTargetHit('Anby', ref)
  const goal = {
    ...hitGoalSetup(db, 'Anby', ref),
    minimum: 1,
    filters: {
      ...initialOptConfig(),
      useEquipped: true,
      optWengine: true,
      useEquippedWengine: true,
      wEngineTypes: ['stun' as const],
      levelLow: 0,
      setFilter4: ['AstralVoice' as const],
      setFilter2: ['SwingJazz' as const],
    },
  }
  const engine = initialWengine('DemaraBatteryMarkII')
  const engines = [db.wengines.new(engine), db.wengines.new(engine)]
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
  const other = db.discs.new({
    ...db.discs.get(ids[1])!,
    level: 0,
    location: '',
  })
  const scores = []
  for (const wengineId of engines) {
    db.wengines.set(wengineId, { location: 'Anby' })
    for (const id of [ids[1], other]) {
      db.discs.set(id, { location: 'Anby' })
      scores.push({
        wengineId,
        disc: id,
        value: (await calculateAgent(db, 'Anby'))!.value!,
      })
    }
  }
  scores.sort((a, b) => b.value - a.value)
  goal.minimum = scores[0].value
  const run = () => findOwnedBuilds(db, goal, new AbortController().signal)
  const result = await run()
  expect(
    result?.builds.map(({ wengineId, discIds, value }) => ({
      wengineId,
      disc: discIds[2],
      value,
    }))
  ).toEqual(scores)
  expect(result?.gap).toBe(0)
  db.wengines.set(engines[0], { location: 'Billy' })
  db.discs.set(ids[1], { location: 'Ellen' })
  db.charMeta.set('Ellen', { keepGear: true })
  const restricted = await run()
  expect(restricted?.builds).toMatchObject([
    { wengineId: engines[1], discIds: { 2: other } },
  ])
  expect(restricted!.gap).toBeGreaterThan(0)
  goal.filters.statFilters.push({
    tag: { q: 'atk', qt: 'initial' },
    value: 1,
    isMax: true,
    disabled: false,
  })
  expect((await run())?.builds).toEqual([])
})

it('keeps every hit of a mixed target even when dropping its W-Engine would raise the total', async () => {
  vi.stubGlobal('Worker', SolverWorker)
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  db.chars.getOrCreate('Billy')
  db.teams.getOrCreate('Billy')
  // The Cannon Rotor and Billy hits exercised by agentCalculator.test.tsx.
  const cannon = db.wengines.new({
    ...initialWengine('CannonRotor'),
    level: 1,
    modification: 0,
    location: 'Billy',
  })
  db.wengines.new(initialWengine('DemaraBatteryMarkII'))
  for (const slotKey of allDiscSlotKeys)
    db.discs.new({
      slotKey,
      rarity: 'S',
      level: 15,
      mainStatKey: discSlotToMainStatKeys[slotKey][0],
      setKey: slotKey <= '4' ? 'AstralVoice' : 'SwingJazz',
      location: 'Billy',
      lock: false,
      trash: false,
      substats: [],
    })
  expect(
    db.teams.setTargetHits('Billy', [
      {
        ref: {
          sheet: 'Billy',
          name: 'BasicAttackFullFirepower_0',
          dim: 'standardDmg',
        },
        count: 100,
        stunned: false,
      },
      {
        ref: { sheet: 'CannonRotor', name: 'damage', dim: 'standardDmg' },
        count: 1,
        stunned: true,
      },
    ])
  ).toBe(true)
  const score = (await calculateAgent(db, 'Billy'))!.value!
  const goal = {
    agent: 'Billy' as const,
    team: db.teams.get('Billy')!,
    minimum: score,
    filters: {
      ...initialOptConfig(),
      optWengine: true,
      wEngineTypes: ['attack' as const, 'stun' as const],
      wlevelLow: 1,
      maxBuildsToShow: 1 as const,
    },
  }
  const run = () => findOwnedBuilds(db, goal, new AbortController().signal)
  expect(await run()).toMatchObject({
    gap: 0,
    builds: [{ wengineId: cannon, value: score }],
  })
  db.wengines.set(cannon, { location: '' })
  expect(await run()).toBeUndefined()
})

it('uses a teammate’s saved fight for both Stunned states but only searches the geared Agent’s slots', async () => {
  vi.stubGlobal('Worker', SolverWorker)
  const db = new ZzzDatabase(1, createTestSandboxStorage(), validation)
  for (const key of ['Ellen', 'Soukaku'] as const) db.chars.getOrCreate(key)
  // Same setup and hit references as the member build comparison in agentCalculator.test.tsx.
  db.teams.getOrCreate('Ellen')
  db.teams.setTeammate('Ellen', 'Soukaku', 0)
  db.teams.setConditional('Ellen', 'Soukaku', 'flyTheFlag', 'Soukaku', null, 1)
  expect(
    db.teams.setTargetHits('Ellen', [
      {
        ref: {
          sheet: 'Ellen',
          name: 'BasicAttackFlashFreezeTrimming_2',
          dim: 'standardDmg',
        },
        count: 3,
        stunned: true,
      },
      {
        ref: {
          sheet: 'Ellen',
          name: 'BasicAttackFlashFreezeTrimming_0',
          dim: 'standardDmg',
        },
        count: 2,
        stunned: false,
      },
    ])
  ).toBe(true)
  const wengineId = db.wengines.new({
    ...initialWengine('BashfulDemon'),
    location: 'Soukaku',
  })
  const discs = allDiscSlotKeys.map((slotKey) =>
    db.discs.new({
      slotKey,
      rarity: 'S',
      level: 15,
      mainStatKey: discSlotToMainStatKeys[slotKey][0],
      setKey: slotKey <= '4' ? 'AstralVoice' : 'SwingJazz',
      location: 'Soukaku',
      lock: false,
      trash: false,
      substats: [],
    })
  )
  const score = (await calculateAgent(db, 'Ellen'))!.value!
  const goal = {
    agent: 'Soukaku' as const,
    team: db.teams.get('Ellen')!,
    minimum: score,
    filters: initialOptConfig(),
  }
  db.teams.setTargetHits('Ellen', [])
  db.discs.set(discs[1], { location: '' })
  const run = () => findOwnedBuilds(db, goal, new AbortController().signal)
  expect(await run()).toMatchObject({
    gap: 0,
    builds: [{ wengineId, discIds: { 2: discs[1] }, value: score }],
  })
  expect(db.discs.get(discs[1])?.location).toBe('')
  db.discs.set(discs[1], { location: 'Ellen' })
  expect((await run())?.builds).toEqual([])
})
