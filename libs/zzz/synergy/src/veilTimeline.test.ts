import { expect, it } from 'vitest'
import { replayVeils, type VeilEvent } from './veilTimeline'

// Fixtures are synthetic. Versioned mechanics and source links in docs/combat-events.md.
const zhao = { type: 'activate', actor: 'Zhao', at: 0 } as const
const lucia = { type: 'activate', actor: 'Lucia', at: 0 } as const
const sunna = { type: 'activate', actor: 'Sunna', at: 0 } as const
const ye = { type: 'activate', actor: 'YeShunguang', at: 0 } as const
const enter = { ...ye, type: 'enterVerdict', stunMultiplier: 150 } as const
const hit = { ...sunna, type: 'hit' } as const
const replay = (at: number, ...events: VeilEvent[]) =>
  replayVeils({ at, events }, ['Sunna', 'YeShunguang', 'Zhao'], {})
it('expires each zone separately, then the lingering buff after the last exit', () => {
  const events = [zhao, { ...sunna, at: 5 }]
  const state = replay(40, ...events)
  expect(state.active).toMatchObject([{ actor: 'Sunna', remaining: 5 }])
  expect(state.zhaoAtk).toBe(true)
  expect(replay(45, ...events).active).toEqual([])
  expect(replay(50, ...events).zhaoAtk).toBe(false)
  expect(replay(59.99, ...events).whiteWaterPresence).toBe(true)
  expect(replay(60, ...events).whiteWaterPresence).toBe(false)
  expect(replay(60, ...events, { ...zhao, at: 30 })).toMatchObject({
    zhaoAtk: true,
    active: [{ actor: 'Zhao', remaining: 10 }],
  })
})
it('counts activations separately from extensions, applies cooldowns and restarts only relevant timers', () => {
  const events: VeilEvent[] = [
    lucia,
    { ...lucia, type: 'extendEx', at: 10 },
    { ...lucia, type: 'extendUltimate', at: 15 },
    { ...lucia, type: 'extend', at: 20 },
  ]
  const state = replayVeils(
    { at: 50, events },
    ['YeShunguang', 'Lucia', 'Aria'],
    { Lucia: { mindscape: 4 } }
  )
  expect(state.active).toMatchObject([{ zone: 'wellspring', remaining: 78 }])
  expect(
    state.resources.filter((r) => r.effect === 'decibels').map((r) => r.at)
  ).toEqual([0, 15])
  expect(state.resources.filter((r) => r.effect === 'swordForce')).toHaveLength(
    1
  )
  expect(state.effects.find((e) => e.actor === 'Lucia')).toMatchObject({
    dreamlitHearth: true,
    cloudcleaveRadiance: false,
    whiteWaterActivation: false,
  })
  expect(state.effects.find((e) => e.actor === 'Aria')?.dreamlitHearth).toBe(
    false
  )
})
it('limits prolonged Wellspring and lets Zhao replace it', () => {
  const repeated: VeilEvent[] = [
    lucia,
    ...Array.from({ length: 10 }, () => ({
      ...lucia,
      type: 'extend' as const,
    })),
  ]
  const run = (events: VeilEvent[]) =>
    replayVeils({ at: 0, events }, ['Lucia', 'Zhao'], {})
  expect(run(repeated).active[0].remaining).toBe(300)
  expect(run([...repeated, zhao]).active).toMatchObject([
    { actor: 'Zhao', remaining: 40 },
  ])
  expect(run([zhao, { ...lucia, type: 'extend' }])).toMatchObject({
    active: [{ actor: 'Lucia', remaining: 80 }],
    zhaoAtk: true,
  })
})
it('keeps only one Delusion Reprise and distinguishes activation from a subsequent hit', () => {
  const events: VeilEvent[] = [sunna, { ...sunna, actor: 'Aria', at: 1 }]
  const run = () => replayVeils({ at: 2, events }, ['Sunna', 'Aria'], {})
  expect(run().active).toMatchObject([{ actor: 'Aria', remaining: 29 }])
  expect(
    run().resources.filter((r) => r.effect === 'fandomPower')
  ).toHaveLength(2)
  expect(run().counterpoint).toBe(false)
  events.push({ ...hit, at: 2 })
  expect(run().counterpoint).toBe(true)
})
it('uses list order at matching timestamps, preserves a snapshot and replaces it on re-entry', () => {
  const events: VeilEvent[] = [ye, sunna, enter, hit]
  expect(replay(1, ...events)).toMatchObject({
    counterpoint: true,
    entry: { stunMultiplier: 150, counterpointActive: false },
  })
  expect(replay(1, ye, sunna, hit, enter).entry?.counterpointActive).toBe(true)
  events.push(
    { ...ye, at: 2, type: 'leaveVerdict' },
    { ...enter, at: 3, stunMultiplier: 180 }
  )
  expect(replay(4, ...events).entry).toMatchObject({
    at: 3,
    stunMultiplier: 180,
    counterpointActive: true,
  })
  expect(replay(16, ...events).entry).toBeUndefined()
  expect(replay(10, ...events, { ...ye, at: 7 }).entry).toBeUndefined()
})
it('pauses only Verdict and retains the entry after the debuff expires', () => {
  const events: VeilEvent[] = [
    ye,
    sunna,
    hit,
    enter,
    { ...ye, at: 1, type: 'pauseVerdict' },
  ]
  expect(replay(41, ...events)).toMatchObject({
    entry: { counterpointActive: true },
    counterpoint: false,
    active: [{ remaining: 15, paused: true }],
  })
  events.push({ ...ye, at: 42, type: 'resumeVerdict' })
  expect(replay(57, ...events).entry).toBeUndefined()
})
it('tracks confirmed physical EX hits by wearer and refreshes the stack timer', () => {
  const event = { ...hit, type: 'physicalExHit' } as const
  const get = (at: number) =>
    replay(at, event, { ...event, at: 1 }, { ...event, at: 39 }).effects
  expect(get(78).map((e) => e.thoughtbop)).toEqual([2, 0, 0])
  expect(get(79)[0].thoughtbop).toBe(0)
})
it('rejects future, out-of-order, ambiguous or impossible transitions', () => {
  for (const events of [
    [enter],
    [ye, enter, enter],
    [ye, { ...enter, stunMultiplier: undefined }],
    [{ ...ye, at: 3 }],
    [{ ...ye, at: 1 }, sunna],
    [lucia],
    [{ ...ye, actor: 'Zhao', type: 'extend' }],
    [ye, { ...ye, type: 'resumeVerdict' }],
  ] as VeilEvent[][])
    expect(() => replay(2, ...events)).toThrow()
  expect(() =>
    replayVeils({ at: 2, events: [lucia, lucia] }, ['Lucia'], {})
  ).toThrow(/extend/)
})
