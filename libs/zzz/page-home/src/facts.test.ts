import { objKeyMap } from '@zenless-companion/common/util'
import {
  allDiscSlotKeys,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
import {
  batteryFact,
  batteryToday,
  builtAgents,
  durationBetween,
  type GearFact,
  gearFact,
  huntsDone,
  leadFact,
  likelyServer,
  newAgents,
  nextWeeklyReset,
  orderRoster,
  pullFact,
  type RosterAgent,
} from './facts'

const now = 1_800_000_000
const day = 86_400

function agent(
  key: CharacterKey,
  { level = 60, discs = 6, wengine = true } = {}
): RosterAgent {
  return {
    key,
    level,
    mindscape: 0,
    equippedDiscs: objKeyMap(allDiscSlotKeys, (slot) =>
      Number(slot) <= discs ? `disc${slot}` : ''
    ),
    equippedWengine: wengine ? 'wengine' : '',
  }
}

describe('gear', () => {
  it('names the Agents without a W-Engine or a disc', () => {
    const roster = [
      agent('Anby', { level: 20, discs: 0, wengine: false }),
      agent('Billy'),
      agent('Rina', { wengine: false }),
      agent('Nicole', { level: 50, discs: 5 }),
    ]
    expect(gearFact(roster, [])).toEqual({
      kind: 'needGear',
      agents: ['Anby', 'Rina', 'Nicole'],
      needsWengine: true,
    })
    expect(gearFact([agent('Nicole', { discs: 5 })], [])).toMatchObject({
      needsWengine: false,
    })
  })
  it('then counts equipped discs below the max level of their rank', () => {
    const disc = (
      location: CharacterKey | '',
      level: number,
      rarity: 'S' | 'A' | 'B'
    ) => ({ location, level, rarity })
    const roster = [agent('Anby'), agent('Billy'), agent('Rina')]
    expect(
      gearFact(roster, [
        disc('Rina', 12, 'S'),
        disc('Rina', 0, 'A'),
        disc('Anby', 9, 'S'),
        disc('Billy', 12, 'A'),
        disc('Billy', 9, 'B'),
        disc('', 0, 'S'),
      ])
    ).toEqual({ kind: 'lowDiscs', count: 3, agents: ['Anby', 'Rina'] })
    expect(gearFact(roster, [disc('Billy', 15, 'S')])).toEqual({
      kind: 'geared',
      count: 3,
    })
    expect(
      gearFact([agent('Anby')], [disc('Billy', 0, 'S'), disc('Anby', 12, 'S')])
    ).toEqual({ kind: 'lowDiscs', count: 1, agents: ['Anby'] })
  })
  it('says nothing without Agents', () => {
    expect(gearFact([], [])).toBeUndefined()
  })
  it('orders the last used Agent, the ones that need gear, and the others', () => {
    const roster = ['Anby', 'Rina', 'Billy', 'Nicole'].map((key) =>
      agent(key as CharacterKey)
    )
    const keys = (lastUsed?: CharacterKey) =>
      orderRoster(roster, ['Nicole', 'Rina'], lastUsed).map(({ key }) => key)
    expect(keys('Billy')).toEqual(['Billy', 'Nicole', 'Rina', 'Anby'])
    expect(keys('Rina')).toEqual(['Rina', 'Nicole', 'Anby', 'Billy'])
    expect(keys()).toEqual(['Nicole', 'Rina', 'Anby', 'Billy'])
  })
  it('leaves out Agents without any gear, unless they are new or nobody has gear', () => {
    const none = { discs: 0, wengine: false }
    const roster = [
      agent('Billy', none),
      agent('Rina', { level: 50, wengine: false }),
      agent('Nicole', { ...none, level: 1 }),
      agent('Anby', { discs: 0 }),
    ]
    const keys = (
      agents: RosterAgent[],
      fresh: CharacterKey[] = [],
      skipped?: CharacterKey[]
    ) => builtAgents(agents, new Set(fresh), skipped).map(({ key }) => key)
    expect(keys(roster)).toEqual(['Anby', 'Rina'])
    expect(keys(roster, ['Nicole'])).toEqual(['Nicole', 'Anby', 'Rina'])
    expect(keys(roster, ['Nicole'], ['Nicole', 'Rina'])).toEqual(['Anby'])
    const bare = [agent('Billy', none), agent('Nicole', none)]
    expect(keys(bare)).toEqual(['Billy', 'Nicole'])
    expect(keys(bare, [], ['Billy'])).toEqual(['Nicole'])
  })
  it('knows new Agents by the date in the game’s data', () => {
    const agents = [
      { id: 1011, obtainedAt: now - 14 * day },
      { id: 1081, obtainedAt: now - 14 * day + 1 },
      { id: 9999, obtainedAt: now },
    ]
    expect([...newAgents({ agents }, now)]).toEqual(['Billy'])
    expect(newAgents({}, now).size).toBe(0)
  })
})

describe('pulls', () => {
  const channel = (type: number, pullsUntilS: number, endsAt?: number) => ({
    id: type * 1000 + 1,
    type,
    scheduleId: 1,
    endsAt,
    cost: [{ itemId: 111, count: 1 }],
    featuredS: [],
    featuredA: [],
    pullsUntilS,
    pullsUntilA: 1,
  })

  it('counts Encrypted Master Tapes and Polychromes on the Agent channel', () => {
    expect(
      pullFact(
        {
          channels: [channel(1, 5), channel(2, 47, now + 6 * day)],
          items: [
            { id: 100, count: 3519 },
            { id: 110, count: 80 },
            { id: 111, count: 9 },
          ],
        },
        now
      )
    ).toEqual({ pulls: 47, affordable: 9 + 21, endsAt: now + 6 * day })
  })
  it('takes an open channel before one that has ended', () => {
    const ends = (...times: (number | undefined)[]) =>
      pullFact({ channels: times.map((time) => channel(2, 47, time)) }, now)
        ?.endsAt
    expect(ends(now - day, now + 9 * day, now + day)).toBe(now + day)
    expect(ends(now - 3 * day, now - day)).toBe(now - day)
    expect(ends(now - day, undefined)).toBeUndefined()
  })
  it('leaves out what is unknown, but an empty item list means none', () => {
    const channels = [channel(2, 47)]
    expect(pullFact({ channels }, now)?.affordable).toBeUndefined()
    expect(pullFact({ channels, items: [] }, now)?.affordable).toBe(0)
    expect(pullFact({}, now)).toBeUndefined()
    expect(pullFact({ channels: [channel(3, 9)] }, now)).toBeUndefined()
  })
})

describe('Battery', () => {
  const battery = (
    count: number,
    recoveredAt?: number,
    updatedAt: number | undefined = recoveredAt
  ) => batteryFact({ items: [{ id: 501, count, recoveredAt }], updatedAt }, now)

  it('recovers 1 every 6 minutes until 240', () => {
    expect(battery(168, now - 90)).toEqual({
      kind: 'filling',
      charge: 168,
      fullAt: now - 90 + 72 * 360,
    })
    expect(battery(168, now - 720)).toMatchObject({ charge: 170 })
    expect(battery(239, now - 359)).toMatchObject({ charge: 239 })
    expect(battery(239, now - 360)).toEqual({ kind: 'full', fullAt: now })
  })
  it('stays within the count if the clocks disagree', () => {
    expect(battery(100, now + 500)).toMatchObject({ charge: 100 })
  })
  it('keeps what items added above the cap', () => {
    expect(battery(300, now - 60)).toEqual({ kind: 'wasFull', charge: 300 })
    expect(battery(240, undefined, now)).toEqual({
      kind: 'wasFull',
      charge: 240,
    })
  })
  it('is left out when unknown or more than a week old', () => {
    expect(batteryFact({}, now)).toBeUndefined()
    expect(batteryFact({ items: [] }, now)).toBeUndefined()
    expect(battery(168, undefined, now)).toBeUndefined()
    expect(battery(168, now - 8 * day)).toBeUndefined()
    expect(battery(240, undefined, now - 8 * day)).toBeUndefined()
  })
})

it.each([
  [6.9 * day, 'day', 6],
  [day, 'day', 1],
  [day - 1, 'hour', 23],
  [3599, 'minute', 59],
  [10, 'minute', 1],
] as const)('describes %i seconds in one unit', (seconds, unit, count) => {
  expect(durationBetween(now, now + seconds)).toEqual({ unit, count })
  expect(durationBetween(now, now - seconds)).toEqual({ unit, count })
})

describe('Battery for today', () => {
  const noon = new Date(2026, 11, 28, 12).getTime() / 1000
  const at = (count: number, recoveredAt?: number) => ({
    updatedAt: noon,
    items: [{ id: 501, count, recoveredAt }],
  })
  it('adds what recovers until midnight, one in 6 minutes', () => {
    expect(batteryToday(at(30, noon), noon)).toBe(30 + 120)
    expect(batteryToday(at(30, noon), noon + 60)).toBe(30 + 120)
    expect(batteryToday(at(230, noon - day), noon)).toBe(240 + 120)
    expect(batteryToday(at(300), noon)).toBe(300 + 120)
  })
  it('is unknown without a recent count', () => {
    expect(batteryToday({}, noon)).toBeUndefined()
    expect(batteryToday(at(30, noon), noon + 8 * day)).toBeUndefined()
  })
})

describe('weekly Notorious Hunts', () => {
  const utc = (time: string) => Date.parse(`${time}Z`) / 1000
  it('resets on Monday at 4:00 of the server', () => {
    const sunday = utc('2026-12-27T12:00')
    expect(nextWeeklyReset('europe', sunday)).toBe(utc('2026-12-28T03:00'))
    expect(nextWeeklyReset('america', sunday)).toBe(utc('2026-12-28T09:00'))
    expect(nextWeeklyReset('asia', sunday)).toBe(utc('2026-12-27T20:00'))
    // The moment itself is already the new week.
    const reset = utc('2026-12-28T03:00')
    expect(nextWeeklyReset('europe', reset - 1)).toBe(reset)
    expect(nextWeeklyReset('europe', reset)).toBe(reset + 7 * day)
  })
  it('starts over after the reset, and is unknown if never ticked', () => {
    expect(huntsDone({ done: 2, resetsAt: now + 1 }, now)).toBe(2)
    expect(huntsDone({ done: 2, resetsAt: now }, now)).toBe(0)
    expect(huntsDone(undefined, now)).toBeUndefined()
  })
  it('guesses the server from the time zone', () => {
    expect([-480, -180, 0, 120, 480, 540].map(likelyServer)).toEqual([
      'america',
      'america',
      'europe',
      'europe',
      'asia',
      'asia',
    ])
  })
})

describe('leadFact', () => {
  const hour = 3600
  const pulls = (endsIn: number, affordable?: number) => ({
    pulls: 40,
    affordable,
    endsAt: now + endsIn,
  })
  const filling = (fullIn: number) =>
    ({ kind: 'filling', charge: 100, fullAt: now + fullIn }) as const
  const gear: GearFact = {
    kind: 'needGear',
    agents: ['Anby'],
    needsWengine: false,
  }
  const lead = (
    facts: Partial<Parameters<typeof leadFact>[0]>,
    updatedAt: number | undefined = now
  ) => leadFact({ canFarm: true, gear, ...facts }, updatedAt, now)

  it('puts a channel first only in its last two days and with a pull to spend', () => {
    const battery = filling(0)
    expect(lead({ pulls: pulls(48 * hour, 3), battery })).toBe('pulls')
    expect(lead({ pulls: pulls(48 * hour), battery })).toBe('pulls')
    expect(lead({ pulls: pulls(48 * hour, 0) })).toBe('farm')
    expect(lead({ pulls: pulls(49 * hour, 3) })).toBe('farm')
    expect(lead({ pulls: pulls(-hour, 3) })).toBe('farm')
  })

  it('puts the Battery first when it is nearly full in recent data', () => {
    expect(lead({ battery: filling(2 * hour) })).toBe('battery')
    expect(lead({ battery: filling(3 * hour) })).toBe('farm')
    expect(lead({ battery: { kind: 'wasFull', charge: 300 } })).toBe('battery')
    const full = { kind: 'full', fullAt: now - hour } as const
    expect(lead({ battery: full }, now - 23 * hour)).toBe('battery')
    expect(lead({ battery: full }, now - 24 * hour)).toBe('farm')
    expect(leadFact({ canFarm: true, battery: full }, undefined, now)).toBe(
      'farm'
    )
  })

  it('falls back to gear and then to what is known', () => {
    const geared = { kind: 'geared', count: 1 } as const
    expect(lead({ canFarm: false })).toBe('gear')
    const calm = { canFarm: false, gear: geared }
    expect(lead({ ...calm, pulls: pulls(90 * hour) })).toBe('pulls')
    expect(lead({ ...calm, battery: filling(9 * hour) })).toBe('battery')
    expect(lead(calm)).toBe('gear')
    expect(leadFact({ canFarm: false }, now, now)).toBeUndefined()
  })
})
