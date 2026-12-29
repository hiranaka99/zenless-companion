import { SandboxStorage } from '@zenless-companion/common/database'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import { afterEach, expect, it, vi } from 'vitest'
import type { Comparison } from './loadouts'
import {
  clearPreviews,
  previewInputs,
  publishPreview,
  readPreview,
} from './preview'
import { query } from './query'

afterEach(() => {
  clearPreviews()
  vi.useRealTimers()
})

async function fixture() {
  const db = new ZzzDatabase(1, new SandboxStorage())
  db.chars.getOrCreate('Anby')
  db.chars.getOrCreate('Nicole')
  db.teams.getOrCreate('Nicole')
  db.teams.setTeammate('Nicole', 'Anby', 0)
  const id = db.wengines.new({
    key: 'HellfireGears',
    level: 60,
    modification: 5,
    phase: 1,
    location: '',
    lock: false,
  })
  const before = db.snapshot()
  const report = (await query(db, 'compare_loadouts', {
    loadouts: [{ agent: 'Anby', pieces: [id] }],
  })) as Comparison
  expect(db.snapshot()).toEqual(before)
  expect(report.impacts).toMatchObject([
    {
      agent: 'Anby',
      changes: [{ slot: 'wengine', before: null, after: { id } }],
    },
    { agent: 'Nicole', changes: [] },
  ])
  return { db, report, inputs: previewInputs(db), id }
}

it('flags an earlier preview after gear changes and rejects publishing an outdated calculation', async () => {
  const { db, report, inputs, id } = await fixture()
  const session = crypto.randomUUID()
  const { url } = publishPreview(db, session, inputs, report)
  const token = url.split('/').at(-1)!
  expect(readPreview(db, session, token).stale).toBe(false)
  expect(() => readPreview(db, crypto.randomUUID(), token)).toThrow(/expired/)
  expect(() =>
    readPreview(new ZzzDatabase(1, new SandboxStorage()), session, token)
  ).toThrow(/expired/)
  db.wengines.set(id, { location: 'Nicole' })
  expect(readPreview(db, session, token).stale).toBe(true)
  expect(() => publishPreview(db, session, inputs, report)).toThrow(/changed/)
  clearPreviews()
  expect(() => readPreview(db, session, token)).toThrow(/expired/)
})

it('expires a link even when the browser throttles background timers', async () => {
  const { db, report, inputs } = await fixture()
  vi.useFakeTimers()
  const session = crypto.randomUUID()
  const { url, expires } = publishPreview(db, session, inputs, report)
  const token = url.split('/').at(-1)!
  expect(expires - Date.now()).toBe(15 * 60 * 1000)
  vi.setSystemTime(expires)
  expect(() => readPreview(db, session, token)).toThrow(/expired/)
})
