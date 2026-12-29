// @vitest-environment jsdom
import {
  createTestSandboxStorage,
  SandboxStorage,
} from '@zenless-companion/common/database'
import { ZzzDatabase } from './Database'
import type { UpgradePlan } from './DataEntries'
import {
  openCopy,
  parseSlotCopyHeader,
  replaceWith,
  slotCopyHeader,
} from './slotCopy'
import { isUntouched } from './untouched'
import { importZOOD, previewZOOD } from './upload'
import { file, importFile, newDatabase, upload } from './uploadTestUtils'

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

const skills = { basic: 9, dodge: 7, assist: 7, special: 11, chain: 11 }
const anby: UpgradePlan = {
  agent: 'Anby',
  level: 60,
  promotion: 5,
  ...skills,
  core: 6,
  wengine: { key: 'SteamOven', level: 60, modification: 5 },
}
const ellen: UpgradePlan = {
  agent: 'Ellen',
  level: 50,
  promotion: 4,
  ...skills,
  special: 9,
  chain: 9,
  core: 4,
}
const later = { ...anby, agent: 'SomeoneNew', later: { stage: 2 } }
const agents = (db: ZzzDatabase) =>
  db.plans.get().plans.map(({ agent }) => agent)

test('plans keep their order through an export, a reload and a new slot', () => {
  const db = newDatabase()
  db.plans.put(anby)
  db.plans.put(ellen)
  expect(db.plans.move('Ellen', 0)).toBe(true)
  expect(file(db).plans).toEqual([ellen, anby])
  expect(new ZzzDatabase(1, db.storage).plans.get().plans).toEqual([
    ellen,
    anby,
  ])
  const other = newDatabase()
  importFile(other, file(db))
  expect(file(other).plans).toEqual([ellen, anby])
})

test('an Agent has one plan, which can change and go', () => {
  const db = newDatabase()
  db.plans.put(anby)
  db.plans.put(ellen)
  db.plans.put({ ...anby, basic: 11 })
  expect(agents(db)).toEqual(['Anby', 'Ellen'])
  expect(db.plans.get().plans[0].basic).toBe(11)
  db.plans.removePlan('Anby')
  expect(agents(db)).toEqual(['Ellen'])
  expect(db.plans.move('Anby', 0)).toBe(false)
})

test('levels that go too far for the Agent level are lowered', () => {
  const db = newDatabase()
  db.plans.put({ ...anby, level: 50, promotion: 5 })
  expect(db.plans.get().plans[0]).toMatchObject({
    level: 50,
    promotion: 5,
    special: 9,
    core: 4,
  })
})

test('a plan is an edit, and a slot with one is not empty', () => {
  const db = newDatabase()
  expect(file(db)).not.toHaveProperty('plans')
  expect(isUntouched(db)).toBe(true)
  db.plans.put(anby)
  expect(isUntouched(db)).toBe(false)
  const { lastEdit } = db.dbMeta.get()
  expect(lastEdit).toBeGreaterThan(0)
  vi.spyOn(Date, 'now').mockReturnValue(lastEdit + 1000)
  db.plans.put(anby)
  importZOOD(db, file(db), false, false)
  expect(db.dbMeta.get().lastEdit).toBe(lastEdit)
})

test.each([
  ['an older backup', upload({ characters: [{ key: 'Ellen', level: 60 }] })],
  ['a ZZZ-Fetcher file', upload({ characters: [] }, 'ZZZ-Fetcher')],
  ['damaged plans', upload({ plans: { Anby: 60 } })],
  ['damaged rows', upload({ plans: [null, 5, {}, { agent: 7 }] })],
])('%s loads without plans and leaves the stored ones', (_, old) => {
  const empty = newDatabase()
  importFile(empty, old)
  expect(empty.plans.isEmpty).toBe(true)
  const db = newDatabase()
  db.plans.put(anby)
  importFile(db, old)
  expect(db.plans.get().plans).toEqual([anby])
})

test('an upload replaces the plans, or adds to them if it keeps the rest', () => {
  const stored = newDatabase()
  stored.plans.put(anby)
  stored.plans.put(ellen)
  const newer = { ...ellen, core: 3 }
  const nicole = { ...ellen, agent: 'Nicole' }
  const plans = upload({ plans: [nicole, newer] })
  const preview = (keep: boolean) =>
    previewZOOD(stored, plans, keep, false).importedDatabase.plans.get().plans
  expect(preview(false)).toEqual([nicole, newer])
  expect(preview(true)).toEqual([anby, newer, nicole])
  expect(stored.plans.get().plans).toEqual([anby, ellen])
})

test('a plan this version does not know is hidden, but not lost', () => {
  const engine = { key: 'SomethingNew', level: 60, modification: 5 }
  const odd = { ...ellen, wengine: engine }
  const db = newDatabase()
  importFile(db, upload({ plans: [later, anby, odd] }))
  expect(db.plans.get().plans).toEqual([anby])
  db.plans.put({ ...anby, core: 5 })
  expect(file(db).plans).toEqual([{ ...anby, core: 5 }, later, odd])
  importFile(db, file(db), { keep: true })
  expect(file(db).plans).toEqual([{ ...anby, core: 5 }, later, odd])
  expect(file(new ZzzDatabase(1, db.storage)).plans).toEqual(file(db).plans)
})

test('slots swap their plans', () => {
  const first = newDatabase()
  const second = new ZzzDatabase(2, new SandboxStorage())
  second.plans.put(anby)
  expect(second.swapStorage(first)).toBe(true)
  expect(new ZzzDatabase(2, second.storage).plans.get().plans).toEqual([anby])
  expect(new ZzzDatabase(1, first.storage).plans.isEmpty).toBe(true)
})

test('the copy of a replaced slot brings its plans back', async () => {
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  importZOOD(db, upload({ plans: [ellen, anby, later] }), false, false)
  const next = db.createStaging()
  expect(await replaceWith(db, next)).toBe(true)
  expect(next.plans.isEmpty).toBe(true)
  const header = slotCopyHeader(1)!
  expect(parseSlotCopyHeader(header)).toBeDefined()
  const copy = await openCopy(next, header)
  expect(file(copy!).plans).toEqual([ellen, anby, later])
})

test('full storage changes nothing in memory', () => {
  const db = newDatabase()
  db.plans.put(anby)
  vi.spyOn(db.storage, 'setString').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError')
  })
  expect(() => db.plans.put(ellen)).toThrow('full')
  expect(agents(db)).toEqual(['Anby'])
})
