import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { ZzzDatabase } from '../Database'
import {
  content,
  file,
  importFile,
  newDatabase,
  upload,
} from '../uploadTestUtils'
import type { EndgameRoom } from './NamedSquadDataManager'

const reload = (db: ZzzDatabase) => new ZzzDatabase(1, db.storage)
const names = (db: ZzzDatabase) => db.namedSquads.list.map(({ name }) => name)
const add = (
  db: ZzzDatabase,
  name: string,
  agents: CharacterKey[] = ['Anby', 'Billy']
) => db.namedSquads.create({ name, agents, bangboo: 'Snap' })!
const room = (room: string, period = '690521'): EndgameRoom => ({
  mode: 'deadlyAssault',
  period,
  room,
})
const shiyu: EndgameRoom = { mode: 'shiyuDefense', period: '62064', room: '1' }

function setup() {
  const db = newDatabase()
  const [a, b, c] = ['A', 'B', 'C'].map((name) => add(db, name))
  return { db, a, b, c }
}

it('keeps names, Agents and Bangboo, and says when the inventory changed', () => {
  const db = newDatabase()
  db.dbMeta.set({ lastEdit: 1 })
  const id = add(db, '  Boss squad ')
  expect(db.dbMeta.get().lastEdit).toBeGreaterThan(1)
  for (const { namedSquads } of [db, reload(db)])
    expect(namedSquads.list).toEqual([
      {
        id,
        name: 'Boss squad',
        agents: ['Anby', 'Billy'],
        bangboo: 'Snap',
        order: 0,
        rooms: [],
      },
    ])
  db.namedSquads.set(id, { bangboo: undefined })
  expect(reload(db).namedSquads.get(id)).not.toHaveProperty('bangboo')
})

it('reads what it can of a damaged squad', () => {
  const { namedSquads } = newDatabase()
  expect(
    namedSquads.validate({
      name: 5,
      agents: ['Anby', 'Anby', 7, 'Billy', 'Nicole', 'Rina'],
      bangboo: 'Nobody',
      order: -1,
      rooms: [room('1'), room('../1'), { ...room('2'), mode: 'other' }, null],
    })
  ).toEqual({
    name: '',
    agents: ['Anby', 'Billy', 'Nicole'],
    order: 0,
    rooms: [room('1')],
  })
  expect(namedSquads.validate('squad')).toBeUndefined()
})

it('leaves stored squads with Agents or Bangboo of a newer version alone', () => {
  const { db, a } = setup()
  const raw = JSON.stringify({ name: 'New', agents: ['Anby', 'NotYet'] })
  db.storage.setString('zzz_namedSquad_7', raw)
  const next = reload(db)
  expect(names(next)).toEqual(['A', 'B', 'C'])
  next.namedSquads.remove(a)
  expect(next.storage.getString('zzz_namedSquad_7')).toBe(raw)
})

it('moves squads within the list', () => {
  const { db, a, c } = setup()
  db.namedSquads.move(c, 0)
  expect(names(db)).toEqual(['C', 'A', 'B'])
  db.namedSquads.move(a, 5)
  expect(names(reload(db))).toEqual(['C', 'B', 'A'])
  db.namedSquads.move('missing', 0)
  expect(names(db)).toEqual(['C', 'B', 'A'])
})

it('brings a deleted squad back to its place, without rooms filled since', () => {
  const { db, a, b } = setup()
  db.namedSquads.assign(room('1'), b)
  db.namedSquads.assign(room('2'), b)
  const deleted = db.namedSquads.remove(b)!
  expect(names(db)).toEqual(['A', 'C'])
  db.namedSquads.assign(room('1'), a)
  expect(db.namedSquads.restore(deleted)).toBe(b)
  expect(names(reload(db))).toEqual(['A', 'B', 'C'])
  expect(db.namedSquads.get(b)?.rooms).toEqual([room('2')])
  // Its ID can belong to another squad by then.
  const copy = db.namedSquads.restore(deleted)!
  expect(copy).not.toBe(b)
  expect(db.namedSquads.get(copy)?.name).toBe('B')
  expect(names(db)).toEqual(['A', 'B', 'B', 'C'])
})

it('plans one squad per room, and nothing for the next period', () => {
  const { db, a, b } = setup()
  const { namedSquads } = db
  namedSquads.assign(shiyu, a)
  namedSquads.assign(room('1'), a)
  namedSquads.assign(room('2'), a)
  namedSquads.assign(room('1'), b)
  expect(namedSquads.inRoom(room('1'))?.id).toBe(b)
  expect(namedSquads.inRoom(room('2'))?.id).toBe(a)
  expect(namedSquads.inRoom(room('1', '690531'))).toBeUndefined()

  namedSquads.assign(room('9', '690531'), b)
  expect(namedSquads.get(a)?.rooms).toEqual([shiyu])
  expect(namedSquads.get(b)?.rooms).toEqual([room('9', '690531')])
  namedSquads.assign(shiyu, undefined)
  expect(namedSquads.inRoom(shiyu)).toBeUndefined()
})

it('uses the first squad in player order for each fight of a period', () => {
  const {
    db: { namedSquads },
    a,
    b,
    c,
  } = setup()
  namedSquads.set(a, { rooms: [room('1'), room('2')] })
  namedSquads.set(b, { rooms: [room('1')] })
  namedSquads.set(c, { rooms: [shiyu, room('2', '690531')] })
  const current = () => namedSquads.inPeriod('deadlyAssault', '690521')
  expect(current().get('1')?.id).toBe(a)
  expect(current().get('2')?.id).toBe(a)
  expect(namedSquads.inPeriod('shiyuDefense', shiyu.period).get('1')?.id).toBe(
    c
  )
  expect(namedSquads.inPeriod('deadlyAssault', '690531').get('2')?.id).toBe(c)
  namedSquads.move(b, 0)
  expect(current().get('1')?.id).toBe(b)
  namedSquads.remove(b)
  expect(current().get('1')?.id).toBe(a)
  namedSquads.assign(room('1'), undefined)
  expect(current().has('1')).toBe(false)
})

it('keeps a deleted Agent in the plan', () => {
  const { db, a } = setup()
  db.chars.getOrCreate('Anby')
  db.chars.remove('Anby')
  expect(reload(db).namedSquads.get(a)?.agents).toEqual(['Anby', 'Billy'])
})

describe('upload', () => {
  it('brings back the same squads in an empty slot', () => {
    const { db, a, b, c } = setup()
    db.namedSquads.remove(a)
    db.namedSquads.move(c, 0)
    db.namedSquads.assign(room('1'), b)
    const other = newDatabase()
    importFile(other, file(db))
    expect(content(other)).toEqual(content(db))
  })

  it.each([true, false])(
    'adds only new squads, at the end, and nothing the second time (keep: %s)',
    (keep) => {
      const { db, a } = setup()
      db.namedSquads.assign(room('1'), a)
      const other = newDatabase()
      add(other, 'Mine')
      const same = add(other, 'B')
      other.namedSquads.assign(room('1'), same)
      for (let i = 0; i < 2; i++) {
        importFile(other, file(db), { keep })
        expect(names(other)).toEqual(['Mine', 'B', 'A', 'C'])
      }
      expect(other.namedSquads.inRoom(room('1'))?.id).toBe(same)
    }
  )

  it('takes over rooms for a squad that is already there', () => {
    const { db, a } = setup()
    const before = file(db)
    db.namedSquads.assign(room('1'), a)
    const other = newDatabase()
    importFile(other, before)
    importFile(other, file(db))
    expect(content(other)).toEqual(content(db))
  })

  it.each([undefined, null, 'x', [null, 5]])(
    'keeps the stored squads for a file with %s',
    (namedSquads) => {
      const { db } = setup()
      importFile(db, upload({ namedSquads }))
      expect(names(db)).toEqual(['A', 'B', 'C'])
    }
  )

  it('reads squads without IDs, and leaves out Agents that it does not know', () => {
    const db = newDatabase()
    importFile(
      db,
      upload({ namedSquads: [{ name: 'X', agents: ['NotYet', 'Anby'] }] })
    )
    expect(db.namedSquads.list).toMatchObject([
      { name: 'X', agents: ['Anby'], rooms: [] },
    ])
  })
})
