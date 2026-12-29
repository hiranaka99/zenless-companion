// @vitest-environment jsdom

import { createTestSandboxStorage } from '@zenless-companion/common/database'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { ZzzDatabase } from './Database'
import { hitGoalSetup } from './hitGoalSetup'
import { openCopy, replaceWith, slotCopyHeader } from './slotCopy'
import { isUntouched } from './untouched'
import { previewZOOD } from './upload'
import { file, importFile, newDatabase, upload } from './uploadTestUtils'

afterEach(() => localStorage.clear())

function goal(agent: CharacterKey, minimum: number) {
  const setup = hitGoalSetup(newDatabase(), agent, {
    sheet: agent,
    name: 'SavedHit',
    dim: 'standardDmg',
  })
  return { ...setup, minimum }
}

test('a goal-only backup keeps priority and the saved fight in another slot and a saved copy', async () => {
  const original = newDatabase()
  original.optimizationGoals.put(goal('Ellen', 800))
  original.optimizationGoals.put(goal('Anby', 600))
  const other = new ZzzDatabase(2, createTestSandboxStorage())
  importFile(other, file(original))
  expect(other.optimizationGoals.get().goals).toMatchObject([
    {
      agent: 'Ellen',
      minimum: 800,
      team: { frames: [{ ref: { name: 'SavedHit' } }] },
    },
    { agent: 'Anby', minimum: 600 },
  ])
  expect(other.chars.size).toBe(0)
  expect(other.plans.isEmpty).toBe(true)
  const empty = other.createStaging()
  expect(await replaceWith(other, empty)).toBe(true)
  const copy = await openCopy(empty, slotCopyHeader(2)!)
  expect(copy?.optimizationGoals.get()).toEqual(
    original.optimizationGoals.get()
  )
  expect(empty.optimizationGoals.get().goals).toEqual([])
})

test('preview respects merge order, updates in place, and replaces only an explicit goal section', () => {
  const db = newDatabase()
  db.optimizationGoals.put(goal('Anby', 100))
  db.optimizationGoals.put(goal('Ellen', 200))
  const backup = upload({
    optimizationGoals: { goals: [goal('Billy', 300), goal('Ellen', 400)] },
  })
  const minima = (slot: ZzzDatabase) =>
    slot.optimizationGoals.get().goals.map((g) => g.minimum)
  expect(minima(previewZOOD(db, backup, true, false).importedDatabase)).toEqual(
    [100, 400, 300]
  )
  expect(
    minima(previewZOOD(db, backup, false, false).importedDatabase)
  ).toEqual([300, 400])
  expect(minima(db)).toEqual([100, 200])
  importFile(db, upload({ plans: [{ agent: 'Anby', level: 50 }] }))
  expect(minima(db)).toEqual([100, 200])
  importFile(db, upload({ optimizationGoals: { goals: [] } }))
  expect(minima(db)).toEqual([])
})

test('future goals and unsupported settings stay inactive and export intact through edits, merge and reload', () => {
  const db = newDatabase()
  const anby = goal('Anby', 600)
  const frame = anby.team.frames[0]
  const future = [
    { ...anby, agent: 'FutureAgent', version: 4 },
    {
      ...anby,
      team: {
        ...anby.team,
        frames: [{ ...frame, ref: { ...frame.ref, attribute: 'future' } }],
      },
    },
    { ...anby, filters: { ...anby.filters, setFilter2: ['FutureSet'] } },
    { ...anby, alternative: { rule: 'future' } },
  ]
  const backup = upload({ optimizationGoals: { goals: future } })
  importFile(db, backup)
  expect(db.optimizationGoals.get().goals).toEqual([])
  expect(file(db).optimizationGoals.goals).toEqual(
    backup.optimizationGoals.goals
  )
  db.optimizationGoals.put(goal('Ellen', 800))
  importFile(db, backup, { keep: true })
  const reloaded = new ZzzDatabase(1, db.storage)
  expect(
    reloaded.optimizationGoals.get().goals.map((goal) => goal.agent)
  ).toEqual(['Ellen'])
  expect(file(reloaded).optimizationGoals.goals.slice(1)).toEqual(
    backup.optimizationGoals.goals
  )
  expect(reloaded.chars.size).toBe(0)
})

test('archived and future archived goals remain separate from active goals on replacement and repeated merges', () => {
  const db = newDatabase()
  const archive = [
    goal('Ellen', 400),
    goal('Ellen', 200),
    { agent: 'FutureAgent', variant: 2 },
  ]
  const backup = upload({
    optimizationGoals: { goals: [goal('Ellen', 500)], archived: archive },
  })
  importFile(db, backup)
  expect(db.optimizationGoals.get().goals.map((goal) => goal.minimum)).toEqual([
    500,
  ])
  expect(file(db).optimizationGoals.archived).toEqual(
    backup.optimizationGoals.archived
  )
  const more = upload({
    optimizationGoals: { goals: [], archived: [archive[1], goal('Anby', 150)] },
  })
  importFile(db, more, { keep: true })
  importFile(db, more, { keep: true })
  expect(
    db.optimizationGoals.get().archived.map((goal) => goal.minimum)
  ).toEqual([400, 200, 150])
  expect(file(db).optimizationGoals.archived.at(-1)).toEqual(archive[2])
  importFile(db, more)
  expect(file(db).optimizationGoals.archived).toEqual(
    more.optimizationGoals.archived
  )
  expect(db.optimizationGoals.get().goals).toEqual([])
})

test('a damaged goal section cannot clear a tracked goal while an older inventory updates the account', () => {
  const db = newDatabase()
  db.optimizationGoals.put(goal('Anby', 600))
  const original = file(db).optimizationGoals
  const accountData = { version: 1, items: [{ id: 100, count: 5 }] }
  importFile(
    db,
    upload(
      { characters: [{ key: 'Anby', level: 50 }], accountData },
      'ZZZ-Fetcher'
    )
  )
  expect(db.chars.get('Anby')?.level).toBe(50)
  expect(db.accountData.get().items).toEqual(accountData.items)
  expect(file(db).optimizationGoals).toEqual(original)
  for (const optimizationGoals of [
    null,
    { goals: 'bad' },
    { goals: [null, {}, 5, goal('Ellen', -1)] },
  ]) {
    importFile(db, upload({ optimizationGoals }))
    expect(file(db).optimizationGoals).toEqual(original)
  }
})

test('future section settings survive edits and merges without becoming active goals', () => {
  const db = newDatabase()
  const future = upload({
    optimizationGoals: {
      version: 9,
      settings: { next: [false, null] },
      unknown: [goal('Billy', 1)],
    },
  }).optimizationGoals
  importFile(db, upload({ optimizationGoals: { goals: [], ...future } }))
  expect(db.optimizationGoals.get().goals).toEqual([])
  expect(isUntouched(db)).toBe(false)
  db.optimizationGoals.put(goal('Ellen', 800))
  importFile(db, upload({ optimizationGoals: { goals: [], version: 10 } }), {
    keep: true,
  })
  importFile(db, upload({}))
  const reloaded = new ZzzDatabase(1, db.storage)
  expect(file(reloaded).optimizationGoals).toMatchObject({
    ...future,
    version: 10,
    goals: [{ agent: 'Ellen' }],
    archived: [],
  })
  importFile(db, upload({ optimizationGoals: { goals: [] } }))
  expect(file(db).optimizationGoals).toEqual({ goals: [], archived: [] })
})
