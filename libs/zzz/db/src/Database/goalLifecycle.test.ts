// @vitest-environment jsdom
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import { ZzzDatabase } from './Database'
import { hitGoalSetup } from './hitGoalSetup'
import { isUntouched } from './untouched'
import { file, importFile } from './uploadTestUtils'

// Same saved hit and unavailable W-Engine reference as optimizationGoals.spec.
const anby = (db: ZzzDatabase, minimum: number) => ({
  ...hitGoalSetup(db, 'Anby', {
    sheet: 'Anby',
    name: 'BasicAttackTurboVolt_0',
    dim: 'standardDmg',
  }),
  minimum,
})

test('priority survives a goal edit and reload in its own database', () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  const entry = db.optimizationGoals
  entry.put(anby(db, 100))
  entry.put({
    ...hitGoalSetup(db, 'Billy', {
      sheet: 'CannonRotor',
      name: 'damage',
      dim: 'standardDmg',
    }),
    minimum: 200,
  })
  expect(entry.move('Billy', 0)).toBe(true)
  entry.put(anby(db, 300))
  const loaded = new ZzzDatabase(1, db.storage)
  expect(loaded.optimizationGoals.get().goals).toMatchObject([
    { agent: 'Billy', minimum: 200 },
    { agent: 'Anby', minimum: 300 },
  ])
  const other = new ZzzDatabase(2, createTestSandboxStorage())
  expect(other.optimizationGoals.get().goals).toEqual([])
})

test('an archive alone protects the slot and restore can only replace the reviewed goal', () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  const entry = db.optimizationGoals
  entry.put(anby(db, 100))
  const original = entry.get().goals[0]
  expect(entry.archive('Anby')).toBe(true)
  expect(entry.get().goals).toEqual([])
  expect(isUntouched(db)).toBe(false)
  entry.put(anby(db, 200))

  const loaded = new ZzzDatabase(1, db.storage).optimizationGoals
  const {
    goals: [current],
    archived: [saved],
  } = loaded.get()
  expect(saved).toEqual(original)
  expect(loaded.restore(saved)).toBe(false)
  loaded.put(anby(db, 300))
  expect(loaded.restore(saved, current)).toBe(false)
  expect(loaded.restore(saved, loaded.get().goals[0])).toBe(true)
  expect(loaded.get().goals).toEqual([original])
  expect(loaded.get().archived).toMatchObject([{ minimum: 300 }])
  loaded.stop('Anby')
  expect(loaded.restore(loaded.get().archived[0])).toBe(true)
  expect(loaded.get().goals).toMatchObject([{ minimum: 300 }])
  expect(loaded.get().archived).toEqual([])
})

test('a backup of a restored goal keeps the displaced comparison and its fight available in another slot', () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  const entry = db.optimizationGoals
  entry.put(anby(db, 100))
  const reading = { value: 95, unit: 'DMG', formulaVersion: '1' } as const
  entry.recordEquipped(entry.get().goals[0], reading)
  entry.archive('Anby')
  db.teams.set('Anby', { enemyDef: 123 })
  entry.put(anby(db, 200))
  entry.recordEquipped(entry.get().goals[0], { ...reading, value: 140 })
  const { goals, archived } = entry.get()
  entry.restore(archived[0], goals[0])

  const other = new ZzzDatabase(2, createTestSandboxStorage())
  importFile(other, file(db))
  const restored = other.optimizationGoals
  expect(restored.get().goals).toMatchObject([
    { minimum: 100, history: { entries: [{ value: 95 }] } },
  ])
  expect(restored.get().archived).toMatchObject([
    {
      minimum: 200,
      team: { enemyDef: 123 },
      history: { entries: [{ value: 140 }] },
    },
  ])
  restored.stop('Anby')
  expect(restored.restore(restored.get().archived[0])).toBe(true)
  expect(restored.get().goals).toEqual(goals)
})
