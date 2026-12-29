// @vitest-environment jsdom
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import { ZzzDatabase } from './Database'
import { initialTeam } from './DataManagers'
import { hitGoalSetup } from './hitGoalSetup'

test('one goal keeps its own fight and rules across edits and reload without adding an Agent or upgrade costs', () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  const optConfigId = db.optConfigs.new({ levelLow: 7, useEquipped: true })
  const frame = initialTeam('Anby').frames[0]
  db.teams.set('Anby', {
    teammates: [
      { characterKey: 'Anby', optConfigId },
      { characterKey: 'Ellen' },
    ],
    enemyDef: 123,
    enemyStunMultiplier: 190,
    enemyPreset: { monsterId: 1, variantId: 2 },
    frames: [
      {
        ...frame,
        critMode: 'crit',
        bonusStats: [
          { tag: { q: 'atk', qt: 'combat' }, value: 250, disabled: false },
        ],
      },
    ],
  })
  db.teams.setBangboo('Anby', 'Knightboo')
  db.teams.setConditional('Anby', 'enemy', 'isStunned', 'Anby', null, 1)
  db.teams.setEnemyStat('Anby', { q: 'resRed_' }, 15)
  const ref = {
    sheet: 'Anby',
    name: 'BasicAttackTurboVolt_0',
    dim: 'standardDmg',
  } as const
  const setup = hitGoalSetup(db, 'Anby', ref)
  for (const minimum of [0, -1, Number.POSITIVE_INFINITY, Number.NaN])
    expect(db.optimizationGoals.put({ ...setup, minimum })).toBe(false)
  expect(db.optimizationGoals.put({ ...setup, minimum: 10 })).toBe(true)
  db.teams.set('Anby', { enemyDef: 567, teammates: [{ characterKey: 'Anby' }] })
  db.teams.setBangboo('Anby', null)
  db.teams.setConditional('Anby', 'enemy', 'isStunned', 'Anby', null, 0)
  db.optConfigs.set(optConfigId, { levelLow: 2 })
  db.optimizationGoals.put({ ...setup, minimum: 12.5 })

  const loaded = new ZzzDatabase(1, db.storage)
  expect(loaded.optimizationGoals.get().goals).toMatchObject([
    {
      agent: 'Anby',
      minimum: 12.5,
      team: {
        teammates: [{ characterKey: 'Anby' }, { characterKey: 'Ellen' }],
        enemyDef: 123,
        enemyStunMultiplier: 190,
        enemyPreset: { monsterId: 1, variantId: 2 },
        bangboo: { key: 'Knightboo' },
        frames: [
          {
            ref,
            critMode: 'crit',
            bonusStats: [{ value: 250 }],
            conditionals: [{ condKey: 'isStunned', condValue: 1 }],
            enemyStats: [{ value: 15 }],
          },
        ],
      },
      filters: { levelLow: 7, useEquipped: true },
    },
  ])
  expect(loaded.chars.size).toBe(0)
  expect(loaded.plans.isEmpty).toBe(true)
  expect(loaded.teams.get('Anby')?.enemyDef).toBe(567)
  expect(loaded.optimizationGoals.stop('Anby')).toBe(true)
  expect(
    new ZzzDatabase(1, loaded.storage).optimizationGoals.get().goals
  ).toEqual([])
})
