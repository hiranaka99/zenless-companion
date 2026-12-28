import { objKeyMap } from '@zenless-companion/common/util'
import {
  allDiscSlotKeys,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
import {
  batteryFact,
  durationBetween,
  gearFact,
  isReady,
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
  it('names the Agents without a W-Engine or a disc, highest level first', () => {
    const roster = [
      agent('Anby', { level: 20, discs: 0, wengine: false }),
      agent('Billy'),
      agent('Rina', { wengine: false }),
      agent('Nicole', { level: 50, discs: 5 }),
    ]
    expect(gearFact(roster, [])).toEqual({
      kind: 'needGear',
      agents: ['Rina', 'Nicole', 'Anby'],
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
  })
  it('says nothing without Agents', () => {
    expect(gearFact([], [])).toBeUndefined()
  })
  it('only calls an Agent ready at Lv. 60 with everything', () => {
    expect(isReady(agent('Anby'))).toBe(true)
    expect(isReady(agent('Anby', { level: 59 }))).toBe(false)
    expect(isReady(agent('Anby', { discs: 5 }))).toBe(false)
    expect(isReady(agent('Anby', { wengine: false }))).toBe(false)
  })
  it('orders the last used Agent, the ones that need gear, and the others', () => {
    const roster = [
      agent('Anby'),
      agent('Billy', { discs: 0 }),
      agent('Rina'),
      agent('Nicole', { wengine: false }),
    ]
    const keys = (lastUsed?: CharacterKey) =>
      orderRoster(roster, lastUsed).map(({ key }) => key)
    expect(keys('Rina')).toEqual(['Rina', 'Billy', 'Nicole', 'Anby'])
    expect(keys('Ellen')).toEqual(['Billy', 'Nicole', 'Anby', 'Rina'])
    expect(keys()).toEqual(['Billy', 'Nicole', 'Anby', 'Rina'])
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
