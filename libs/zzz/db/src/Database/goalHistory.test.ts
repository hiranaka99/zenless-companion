// @vitest-environment jsdom
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import { ZzzDatabase } from './Database'
import { hitGoalSetup } from './hitGoalSetup'

function trackedGoal() {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  db.chars.getOrCreate('Anby')
  const setup = hitGoalSetup(db, 'Anby', {
    sheet: 'Anby',
    name: 'BasicAttackTurboVolt_0',
    dim: 'standardDmg',
  })
  db.optimizationGoals.put({ ...setup, minimum: 100 })
  return db
}

test('keeps the first equipped observation and a drop, skipping repeats across reloads', () => {
  const db = trackedGoal()
  const goals = db.optimizationGoals
  const reading = { value: 100, unit: 'DMG', formulaVersion: '1' } as const
  const before = Date.now()
  goals.recordEquipped(goals.get().goals[0], reading)
  const loaded = new ZzzDatabase(1, db.storage).optimizationGoals
  expect(loaded.recordEquipped(loaded.get().goals[0], reading)).toBe(false)
  loaded.recordEquipped(loaded.get().goals[0], { ...reading, value: 99.999 })
  const history = loaded.get().goals[0].history!
  expect(history.entries).toMatchObject([
    { ...reading, minimum: 100 },
    { value: 99.999, minimum: 100 },
  ])
  expect(history.entries[0].at).toBeGreaterThanOrEqual(before)
  expect(history.entries[1].at).toBeLessThanOrEqual(Date.now())
})

test('marks changes to the comparison even if the equipped number stays the same', () => {
  const db = trackedGoal()
  const goals = db.optimizationGoals
  const current = () => goals.get().goals[0]
  const record = (formulaVersion = '1') =>
    goals.recordEquipped(current(), { value: 100, unit: 'DMG', formulaVersion })
  const original = current()
  record()
  goals.put({ ...original, minimum: 110 })
  record()
  const another = hitGoalSetup(db, 'Anby', {
    sheet: 'Anby',
    name: 'BasicAttackTurboVolt_1',
    dim: 'standardDmg',
  })
  goals.put({ ...another, minimum: 110 })
  record()
  goals.put({
    ...another,
    team: { ...another.team, enemyDef: 123 },
    minimum: 110,
  })
  record()
  record('2')
  const history = new ZzzDatabase(1, db.storage).optimizationGoals.get()
    .goals[0].history!
  expect(history.entries).toMatchObject([
    { minimum: 100 },
    { minimum: 110 },
    { targetChanged: true },
    { setupChanged: true },
    { formulaVersion: '2' },
  ])
  expect(history.entries[2].setupChanged).toBeFalsy()
  expect(history.entries[3].targetChanged).toBeFalsy()
})

test('retains the latest 50 changes per goal and starts fresh after removal', () => {
  const db = trackedGoal()
  const goals = db.optimizationGoals
  for (let value = 1; value <= 52; value++)
    goals.recordEquipped(goals.get().goals[0], {
      value,
      unit: 'DMG',
      formulaVersion: '1',
    })
  const loaded = new ZzzDatabase(1, db.storage).optimizationGoals
  const goal = loaded.get().goals[0]
  expect(goal.history!.entries).toHaveLength(50)
  expect(goal.history!.entries[0].value).toBe(3)
  expect(goal.history!.entries.at(-1)?.value).toBe(52)
  loaded.stop('Anby')
  loaded.put(goal)
  expect(loaded.get().goals[0].history).toBeUndefined()
})

test('rejects temporary builds, unavailable numbers, obsolete goals and observations from another slot', () => {
  const db = trackedGoal()
  const goals = db.optimizationGoals
  const goal = goals.get().goals[0]
  const reading = { value: 100, unit: 'DMG', formulaVersion: '1' } as const
  const trial = db.cloneForEquipment().optimizationGoals
  expect(trial.recordEquipped(trial.get().goals[0], reading)).toBe(false)
  expect(goals.recordEquipped(goal, { ...reading, value: Number.NaN })).toBe(
    false
  )
  goals.put({ ...goal, minimum: 101 })
  expect(goals.recordEquipped(goal, reading)).toBe(false)
  const other = new ZzzDatabase(2, createTestSandboxStorage()).optimizationGoals
  other.put(goal)
  expect(other.recordEquipped(goals.get().goals[0], reading)).toBe(false)
  expect(other.get().goals[0].history).toBeUndefined()
  expect(goals.get().goals[0].history).toBeUndefined()
})

test('ignores calculation noise unless it changes whether the build meets the minimum', () => {
  const goals = trackedGoal().optimizationGoals
  const record = (value: number) =>
    goals.recordEquipped(goals.get().goals[0], {
      value,
      unit: 'DMG',
      formulaVersion: '1',
    })
  record(100)
  record(100.000000000001)
  record(99.999999999999)
  expect(
    goals.get().goals[0].history?.entries.map((entry) => entry.value)
  ).toEqual([100, 99.999999999999])
})
