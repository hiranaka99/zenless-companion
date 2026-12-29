import type { NamedSquad } from '@zenless-companion/zzz/db'
import {
  type EndgameFight,
  type EndgameStage,
  fetchCurrentPeriods,
} from '@zenless-companion/zzz/db-ui'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import {
  agentsMatching,
  daysUntil,
  overlapsOf,
  roomsOf,
  sortStages,
} from './endgame'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const room = (weak: object, resists: object, more: object = {}) => ({
  monster_list: { 11454: { id: 20007, name: 'Heavy Striker' } },
  monster_weakness: weak,
  monster_resistance: resists,
  ...more,
})

/** Answers in the shapes that the host had on 28 December 2026. */
async function load(details: { boss: object; shiyu: object }) {
  vi.useFakeTimers({ now: new Date(2026, 11, 28, 12), toFake: ['Date'] })
  const period = { begin: '2026-12-25 04:00:00', end: '2027-01-08 03:59:59' }
  const files: Record<string, object> = {
    'manifest.json': { zzz: { live: '3.4' } },
    'zzz/3.4/boss.json': { 690521: period },
    'zzz/3.4/shiyu.json': { 62064: period },
    'zzz/3.4/en/boss/690521.json': details.boss,
    'zzz/3.4/en/shiyu/62064.json': details.shiyu,
  }
  vi.stubGlobal('fetch', async (url: string) =>
    Response.json(files[url.slice('https://static.nanoka.cc/'.length)])
  )
  const { periods } = fetchCurrentPeriods()
  return {
    boss: await periods.deadlyAssault,
    shiyu: await periods.shiyuDefense,
  }
}

const details = {
  boss: {
    modes: [
      {
        id: 690522,
        zone_type: 1002,
        zone: {
          69052201: {
            name: 'Aberrant',
            monster_level: 70,
            layer_room: { 690522011: room({ 201: 'Fire' }, {}) },
          },
        },
      },
      {
        id: 690521,
        zone_type: 1001,
        zone: {
          69052101: {
            name: 'Kelim',
            monster_level: 70,
            layer_room: { 690521011: room({ 201: 'Fire' }, { 202: 'Ice' }) },
          },
          69052102: {
            name: 'Thrall',
            monster_level: 70,
            layer_room: {
              690521021: room(
                { 202: 'Ice', 200: 'Physical', 204: 'Wind' },
                { 203: 'Electric' }
              ),
            },
          },
        },
      },
    ],
  },
  shiyu: {
    zone: {
      6206404: {
        name: 'Critical Node: Fourth Frontier',
        stage_num: 4,
        monster_level: 65,
        child: [],
        layer_room: {
          62064041: room({ 205: 'Ether' }, {}),
          62064042: room({ 999: 'New' }, {}, { monster_resistance: undefined }),
        },
      },
      6206405: {
        name: '',
        stage_num: 5,
        monster_level: 0,
        child: [62064051, 62064052],
        layer_room: {},
      },
      62064051: {
        name: 'Room 1',
        stage_num: 5,
        monster_level: 70,
        layer_room: { 62064051: room({}, {}) },
      },
      62064052: {
        name: 'Room 2',
        stage_num: 5,
        monster_level: 70,
        layer_room: { 62064052: room({}, {}) },
      },
    },
  },
}
const shape = (stages: EndgameStage[]) =>
  stages.map(({ kind, number, fights }) => [
    kind,
    number,
    fights.map(({ id }) => id),
  ])

it('has one fight for each room, and groups them as the game does', async () => {
  const { boss, shiyu } = await load(details)
  expect([boss.id, shiyu.id]).toEqual(['690521', '62064'])
  expect(shape(sortStages(boss.stages))).toEqual([
    ['trial', undefined, ['690521011', '690521021']],
    ['adversity', undefined, ['690522011']],
  ])
  expect(shape(sortStages(shiyu.stages))).toEqual([
    ['lastFrontier', 5, ['62064051', '62064052']],
    ['frontier', 4, ['62064041', '62064042']],
  ])
  expect(roomsOf(shiyu.stages).map(({ index }) => index)).toEqual([1, 2, 1, 2])
})

it('reads weaknesses, and leaves out a list that it only knows in part', async () => {
  const { boss, shiyu } = await load(details)
  const [, trial] = boss.stages
  expect(trial.fights[1]).toMatchObject({
    name: 'Thrall',
    level: 70,
    enemies: [{ monsterId: 20007, variantId: 11454, name: 'Heavy Striker' }],
    weaknesses: ['physical', 'ice', 'wind'],
    resistances: ['electric'],
  })
  const [known, unknown] = shiyu.stages[0].fights
  expect(known).toMatchObject({ weaknesses: ['ether'], resistances: [] })
  expect(unknown.weaknesses).toBeUndefined()
  expect(unknown.resistances).toBeUndefined()
})

it('finds Agents of a matching Attribute, and none without a weakness', () => {
  const match = (weaknesses: EndgameFight['weaknesses']) =>
    agentsMatching(
      ['Miyabi', 'Nicole', 'Soldier11'],
      { weaknesses },
      (key) => getCharacterMeta(key).attribute
    )
  expect(match(['ice', 'fire'])).toEqual(['Miyabi', 'Soldier11'])
  expect(match([])).toEqual([])
  expect(match(undefined)).toEqual([])
})

describe('Agents in two squads', () => {
  const fight = (id: string): EndgameFight => ({
    id,
    name: '',
    level: 70,
    enemies: [],
  })
  const stage = (kind: EndgameStage['kind'], ...ids: string[]) => ({
    id: `${kind}${ids}`,
    kind,
    fights: ids.map(fight),
  })
  const mine: Pick<NamedSquad, 'agents' | 'bangboo'> = {
    agents: ['Anby', 'Nicole'],
    bangboo: 'Snap',
  }
  const find = (
    mode: 'deadlyAssault' | 'shiyuDefense',
    stages: EndgameStage[],
    other: typeof mine
  ) => {
    const places = roomsOf(stages)
    const assignments = new Map([
      ['1', mine],
      ['2', other],
    ])
    return overlapsOf(mode, places, places[0], mine, assignments).map(
      ({ place, ...rest }) => ({ ...rest, room: place.fight.id })
    )
  }
  const same = { ...mine, agents: ['Nicole', 'Billy'] } satisfies typeof mine

  it('are forbidden in Trial, and so is the same Bangboo', () => {
    const stages = [stage('trial', '1', '2', '3')]
    expect(find('deadlyAssault', stages, same)).toEqual([
      { agents: ['Nicole'], bangboo: 'Snap', forbidden: true, room: '2' },
    ])
    expect(
      find('deadlyAssault', stages, { agents: ['Billy'], bangboo: 'Snap' })
    ).toEqual([{ agents: [], bangboo: 'Snap', forbidden: true, room: '2' }])
    expect(find('deadlyAssault', stages, { agents: ['Billy'] })).toEqual([])
  })

  it('are forbidden in the rooms of the last frontier, but a Bangboo is not', () => {
    const stages = [stage('lastFrontier', '1', '2')]
    expect(find('shiyuDefense', stages, same)).toEqual([
      { agents: ['Nicole'], forbidden: true, room: '2' },
    ])
    expect(
      find('shiyuDefense', stages, { agents: ['Billy'], bangboo: 'Snap' })
    ).toEqual([])
  })

  it('are only mentioned where the game states no rule', () => {
    const note = {
      agents: ['Nicole'],
      bangboo: 'Snap',
      forbidden: false,
      room: '2',
    }
    expect(
      find(
        'deadlyAssault',
        [stage('trial', '1'), stage('adversity', '2')],
        same
      )
    ).toEqual([note])
    expect(find('shiyuDefense', [stage('frontier', '1', '2')], same)).toEqual([
      note,
    ])
  })

  it('do not matter in different frontiers', () => {
    expect(
      find(
        'shiyuDefense',
        [stage('lastFrontier', '1'), stage('frontier', '2')],
        same
      )
    ).toEqual([])
  })
})

it('counts calendar days until the end', () => {
  const end = new Date(2027, 0, 1, 3, 59, 59)
  expect(daysUntil(end, new Date(2026, 11, 28, 23))).toBe(4)
  expect(daysUntil(end, new Date(2026, 11, 31, 23))).toBe(1)
  expect(daysUntil(end, new Date(2027, 0, 1, 1))).toBe(0)
})
