// @vitest-environment jsdom
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import { ZzzDatabase } from './Database'
import { getTeamTarget } from './DataManagers'
import { goalSetup, hitGoalSetup } from './hitGoalSetup'
import { file, importFile } from './uploadTestUtils'

test('a stat is a single target, and invalid frames never replace it with a partial total', () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  const stat = { sheet: 'stat', name: 'crit_', dim: 'final' } as const
  const setup = hitGoalSetup(db, 'Anby', stat)
  const goal = { ...setup, minimum: 0.125 }
  expect(db.optimizationGoals.put(goal)).toBe(true)
  const [frame] = setup.team.frames
  const hit = {
    ...frame,
    ref: {
      sheet: 'Anby',
      name: 'BasicAttackTurboVolt_0',
      dim: 'standardDmg',
    } as const,
  }
  for (const frames of [
    [],
    [hit, frame],
    [hit, { ...hit, multiplier: 0 }],
    [hit, { ...hit, ref: undefined }],
    [hit, { ...hit, stunned: 'false' }],
    [{ ...hit, stunned: true }],
    [
      {
        ...hit,
        conditionals: [
          {
            sheet: 'enemy',
            src: 'unknown',
            dst: null,
            condKey: 'isStunned',
            condValue: 1,
          },
        ],
      },
    ],
    [{ ...hit, critMode: 'future' }],
    [{ ...hit, ref: { ...hit.ref, attribute: 'future' } }],
    Array(11).fill(hit),
  ]) {
    const invalid = { ...goal, team: { ...goal.team, frames } }
    expect(db.optimizationGoals.put(invalid)).toBe(false)
  }
  const [saved] = new ZzzDatabase(1, db.storage).optimizationGoals.get().goals
  expect(saved.minimum).toBe(0.125)
  expect(getTeamTarget(saved.team).hits).toEqual([{ ref: stat, count: 1 }])
})

test('a teammate total keeps the full ordered fight and the geared Agent’s own filters', () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  const rules = db.optConfigs.new({ levelLow: 7 })
  db.teams.setTeammateOptConfigId('Ellen', 'Ellen', rules)
  db.teams.set('Anby', {
    teammates: [{ characterKey: 'Anby' }, { characterKey: 'Ellen' }],
    enemyDef: 123,
  })
  const ref = {
    sheet: 'Anby',
    name: 'BasicAttackTurboVolt_0',
    dim: 'standardDmg',
  } as const
  const hits = [
    { ref, count: 2, stunned: true },
    { ref, count: 0.5, stunned: false },
  ]
  db.teams.setTargetHits('Anby', hits)
  db.teams.setTargetName('Anby', 'Combo')
  const setup = goalSetup(db, 'Ellen', 'Anby')
  expect(db.optimizationGoals.put({ ...setup, minimum: 10 })).toBe(true)
  db.teams.setTargetHits('Anby', [])
  const restored = new ZzzDatabase(2, createTestSandboxStorage())
  importFile(restored, file(new ZzzDatabase(1, db.storage)))
  const [goal] = new ZzzDatabase(2, restored.storage).optimizationGoals.get()
    .goals
  expect(goal).toMatchObject({
    agent: 'Ellen',
    filters: { levelLow: 7 },
    team: {
      teammates: [{ characterKey: 'Anby' }, { characterKey: 'Ellen' }],
      enemyDef: 123,
    },
  })
  expect(getTeamTarget(goal.team)).toMatchObject({ name: 'Combo', hits })
})
