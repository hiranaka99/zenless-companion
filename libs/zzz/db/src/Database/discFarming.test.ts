// @vitest-environment jsdom

import { createTestSandboxStorage } from '@zenless-companion/common/database'
import {
  type DiscGuide,
  getDiscGuide,
  getRecommendedDiscs,
  guideOverrides,
} from '@zenless-companion/zzz/stats/recommended-discs'
import { ZzzDatabase } from './Database'
import { openCopy, replaceWith, slotCopyHeader } from './slotCopy'
import { file, importFile, newDatabase, upload } from './uploadTestUtils'

afterEach(() => localStorage.clear())

test('an ordered watchlist survives reload, backup and a saved copy without owning any Agents', async () => {
  const db = newDatabase()
  db.discFarming.set({ manual: ['Ellen', 'Anby'] })
  const reloaded = new ZzzDatabase(1, db.storage)
  const other = new ZzzDatabase(2, createTestSandboxStorage())
  expect(other.discFarming.get().manual).toEqual([])
  importFile(other, file(reloaded))
  expect(other.discFarming.get().manual).toEqual(['Ellen', 'Anby'])
  expect(other.chars.size).toBe(0)

  const empty = other.createStaging()
  expect(await replaceWith(other, empty)).toBe(true)
  const copy = await openCopy(empty, slotCopyHeader(2)!)
  expect(copy?.discFarming.get().manual).toEqual(['Ellen', 'Anby'])
  expect(empty.discFarming.get().manual).toEqual([])
  expect(reloaded.discFarming.get().manual).toEqual(['Ellen', 'Anby'])
})

test('older uploads leave watches alone and merging appends new Agents once in file order', () => {
  const db = newDatabase()
  importFile(db, upload({}))
  expect(db.discFarming.get().manual).toEqual([])
  db.discFarming.set({ manual: ['Billy', 'Anby'] })
  importFile(db, upload({ characters: [{ key: 'Ellen' }] }, 'ZZZ-Fetcher'))
  importFile(db, upload({ discFarming: { manual: ['FutureAgent'] } }))
  expect(db.discFarming.get().manual).toEqual(['Billy', 'Anby'])

  const backup = upload({
    discFarming: { manual: ['Ellen', 'Billy', 'Nicole', 'Ellen'] },
  })
  importFile(db, backup, { keep: true })
  expect(db.discFarming.get().manual).toEqual([
    'Billy',
    'Anby',
    'Ellen',
    'Nicole',
  ])
  importFile(db, backup)
  expect(db.discFarming.get().manual).toEqual(['Ellen', 'Billy', 'Nicole'])
  importFile(db, file(newDatabase()))
  expect(db.discFarming.get().manual).toEqual([])
})

test('goal opt-outs survive a manual edit, a backup and a merge with older watches', () => {
  const db = newDatabase()
  db.discFarming.set({ ignoredGoals: ['Billy'] })
  db.discFarming.set({ manual: ['Billy'] })
  const other = new ZzzDatabase(2, createTestSandboxStorage())
  importFile(other, file(db))
  expect(other.discFarming.get().ignoredGoals).toEqual(['Billy'])
  importFile(other, upload({ discFarming: { manual: ['Ellen'] } }), {
    keep: true,
  })
  expect(other.discFarming.get()).toMatchObject({
    manual: ['Billy', 'Ellen'],
    ignoredGoals: ['Billy'],
  })
  importFile(other, upload({ discFarming: { manual: ['Ellen'] } }))
  expect(other.discFarming.get()).toMatchObject({
    ignoredGoals: ['Billy'],
  })
  importFile(other, file(newDatabase()))
  expect(other.discFarming.get().ignoredGoals).toEqual([])
})

test('older presets and custom thresholds are ignored without losing Watchlist data', () => {
  for (const strictness of [
    'strict',
    { chance: 35, useful: 2, otherSets: true },
  ]) {
    const db = newDatabase()
    const saved = {
      manual: ['Billy'],
      guides: { Billy: { useful: ['pen'] } },
      combinationLimit: 4,
    }
    importFile(db, upload({ discFarming: { ...saved, strictness } }))
    const reloaded = new ZzzDatabase(1, db.storage)
    expect(reloaded.discFarming.get()).toMatchObject(saved)
    expect(reloaded.discFarming.get()).not.toHaveProperty('strictness')
  }
})

test('named rules survive reload, restore and older uploads independently of watches', async () => {
  const db = newDatabase()
  const rule = {
    agent: 'Billy',
    name: 'Next build',
    enabled: true,
    future: true,
    sets: ['SwingJazz', 'WoodpeckerElectro'],
    slots: ['4'],
    mains: { '4': ['atk_'] },
    required: ['pen'],
    preferred: ['crit_'],
    starting: 2,
    chance: 35,
  } satisfies import('./DataEntries').DiscRule
  const rules = [rule, { ...rule, name: 'Later', enabled: false }]
  db.discFarming.set({ rules, ignoredGoals: ['Billy'] })
  const reloaded = new ZzzDatabase(1, db.storage)
  expect(reloaded.discFarming.get().rules).toEqual(rules)
  expect(reloaded.discFarming.set({ rules: [rule, rule] })).toBe(false)
  expect(reloaded.discFarming.get().rules).toEqual(rules)
  const other = new ZzzDatabase(2, createTestSandboxStorage())
  expect(other.discFarming.get().rules).toEqual([])
  importFile(other, file(reloaded))
  importFile(other, upload({ discFarming: { manual: ['Ellen'] } }))
  expect(other.discFarming.get()).toMatchObject({
    rules,
    ignoredGoals: ['Billy'],
    manual: ['Ellen'],
  })
  const empty = other.createStaging()
  expect(await replaceWith(other, empty)).toBe(true)
  expect(
    (await openCopy(empty, slotCopyHeader(2)!))?.discFarming.get().rules
  ).toEqual(rules)
  expect(empty.discFarming.get().rules).toEqual([])
})

test('merging keeps local edits by Agent and name and never broadens invalid rules', () => {
  const db = newDatabase()
  const rule = {
    agent: 'Billy',
    name: 'Plan',
    enabled: true,
    future: false,
    sets: [],
    slots: ['4'],
    mains: { '4': ['atk_'] },
    required: ['crit_'],
    preferred: ['atk'],
    starting: 1,
  }
  const receive = (rules: object[], keep = false) =>
    importFile(db, upload({ discFarming: { manual: ['Billy'], rules } }), {
      keep,
    })
  receive([rule])
  const another = { ...rule, agent: 'Ellen' }
  receive([{ ...rule, enabled: false }, another], true)
  receive([another], true)
  for (const invalid of [
    { name: '  ' },
    { slots: [] },
    { slots: ['3'] },
    { mains: { 4: ['pen_'] } },
    { required: ['atk_'] },
    { required: ['atk'] },
    { starting: 3 },
    { chance: 0 },
    { preferred: [], required: ['atk', 'crit_', 'crit_dmg_', 'hp', 'pen'] },
    { sets: ['Unknown'] },
  ])
    receive([{ ...rule, ...invalid }])
  expect(db.discFarming.get().rules).toEqual([rule, another])
})

test('a required stat may double as a main stat unless every allowed disc has it', () => {
  const db = newDatabase()
  const rule = {
    agent: 'Norma',
    name: 'Either way',
    enabled: true,
    future: false,
    sets: [],
    slots: ['4'],
    mains: { '4': ['crit_', 'crit_dmg_'] },
    required: ['crit_', 'crit_dmg_'],
    preferred: [],
    starting: 1,
  } satisfies import('./DataEntries').DiscRule
  expect(db.discFarming.set({ rules: [rule] })).toBe(true)
  for (const invalid of [
    { mains: { '4': ['crit_' as const] } },
    { starting: 2 },
  ])
    expect(db.discFarming.set({ rules: [{ ...rule, ...invalid }] })).toBe(false)
  expect(db.discFarming.get().rules).toEqual([rule])
})

test('keeps the automatic Search limit local to the database through reload and older imports', () => {
  const db = newDatabase()
  db.discFarming.set({ combinationLimit: 0 })
  const other = new ZzzDatabase(2, createTestSandboxStorage())
  expect(other.discFarming.get().combinationLimit).toBe(2)
  importFile(other, file(new ZzzDatabase(1, db.storage)))
  importFile(other, upload({}, 'ZZZ-Fetcher'))
  importFile(other, upload({ discFarming: { manual: ['Billy'] } }))
  importFile(
    other,
    upload({ discFarming: { manual: [], combinationLimit: 100000 } })
  )
  expect(other.discFarming.get().combinationLimit).toBe(0)
})

test('guide edits override only changed fields and survive reload, older backups and merges', () => {
  const db = newDatabase()
  const original = getRecommendedDiscs('Ellen')
  const custom = {
    sets: ['SwingJazz'],
    slot4: ['hp_'],
    useful: ['pen'],
  } satisfies Partial<DiscGuide>
  const changes = guideOverrides('Ellen', { ...original, ...custom })
  expect(db.discFarming.saveGuideOverrides('Ellen', changes)).toBe(true)
  expect(db.discFarming.isEmpty).toBe(false)
  const reloaded = new ZzzDatabase(1, db.storage)
  expect(reloaded.discFarming.get().guides).toEqual({ Ellen: custom })
  const other = new ZzzDatabase(2, createTestSandboxStorage())
  importFile(other, file(reloaded))
  importFile(other, upload({ discFarming: { manual: ['Billy'] } }))
  importFile(other, upload({}, 'ZZZ-Fetcher'))
  expect(getDiscGuide('Ellen', other.discFarming.watches.guides.Ellen)).toEqual(
    {
      ...original,
      ...custom,
    }
  )
  importFile(
    other,
    upload({
      discFarming: {
        manual: [],
        guides: { Ellen: { useful: ['crit_'] }, Billy: custom },
      },
    }),
    { keep: true }
  )
  expect(other.discFarming.get().guides).toEqual({
    Ellen: custom,
    Billy: custom,
  })
  const reset = guideOverrides('Ellen', original)
  expect(db.discFarming.saveGuideOverrides('Ellen', reset)).toBe(true)
  expect(db.discFarming.isEmpty).toBe(true)
  expect(other.discFarming.saveGuideOverrides('Ellen', reset)).toBe(true)
  expect(other.discFarming.get().guides).toEqual({ Billy: custom })
})

test('invalid guides cannot overwrite existing preferences', () => {
  const db = newDatabase()
  db.discFarming.set({ guides: { Ellen: { useful: ['pen'] } } })
  const { guides } = db.discFarming.get()
  for (const invalid of [
    { slot4: ['ice_dmg_'] },
    { sets: [] },
    { slot5: ['hp_', 'hp_'] },
    { useful: [] },
    { useful: ['unknown'] },
    { slot1: ['hp'] },
    {},
  ]) {
    importFile(
      db,
      upload({ discFarming: { manual: ['Ellen'], guides: { Ellen: invalid } } })
    )
    expect(db.discFarming.get().guides).toEqual(guides)
  }
  expect(db.discFarming.set({ guides: { Ellen: { slot6: ['crit_'] } } })).toBe(
    false
  )
  expect(db.discFarming.get().guides).toEqual(guides)
})

test('entries from a newer version are left out without losing the others', () => {
  const rule = {
    agent: 'Billy',
    name: 'Plan',
    enabled: true,
    future: false,
    sets: [],
    slots: ['4'],
    mains: { '4': ['atk_'] },
    required: ['crit_'],
    preferred: ['atk'],
    starting: 1,
  }
  const saved = {
    combinationLimit: 4,
    manual: ['Ellen', 'FutureAgent', 'Anby'],
    ignoredGoals: ['FutureAgent', 'Nicole'],
    guides: {
      FutureAgent: { useful: ['pen'] },
      Ellen: { useful: ['pen'] },
      Billy: { sets: ['FutureSet'] },
    },
    rules: [
      { ...rule, agent: 'FutureAgent' },
      rule,
      { ...rule, enabled: false },
      { ...rule, name: 'Future set', sets: ['FutureSet'] },
    ],
  }
  const readable = {
    combinationLimit: 4,
    manual: ['Ellen', 'Anby'],
    ignoredGoals: ['Nicole'],
    guides: { Ellen: { useful: ['pen'] } },
    rules: [rule],
  }
  const stored = newDatabase()
  stored.storage.set(stored.discFarming.toStorageKey(), saved)
  const imported = newDatabase()
  importFile(imported, upload({ discFarming: saved }))
  for (const db of [new ZzzDatabase(1, stored.storage), imported]) {
    expect(db.discFarming.get()).toEqual(readable)
    // A local edit is still refused as a whole.
    for (const edit of [
      { manual: saved.manual },
      { ignoredGoals: saved.ignoredGoals },
      { guides: saved.guides },
      { rules: saved.rules },
    ])
      expect(db.discFarming.set(edit as object)).toBe(false)
    expect(db.discFarming.get()).toEqual(readable)
  }
})
