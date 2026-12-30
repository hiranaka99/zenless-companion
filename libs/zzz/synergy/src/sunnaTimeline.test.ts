import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { expect, it } from 'vitest'
import { replayVeils, type VeilEvent } from './veilTimeline'

// Synthetic clocks. See docs/sunna-events.md for the 3.4 predicates.
const event = (
  type: VeilEvent['type'],
  at = 0,
  actor: CharacterKey = 'Sunna'
): VeilEvent => ({ type, at, actor })
const hit = (at: number, actor: CharacterKey = 'Piper') =>
  event('gazeHeavyHit', at, actor)
const mark = event('applyGaze')
const stun = event('stunStart')
const ex = event('bubblegumBarrage')
const damage = (at: number, actor: CharacterKey = 'Piper') =>
  event('gazeDamage', at, actor)
function replay(mindscape: number, at: number, ...events: VeilEvent[]) {
  return replayVeils({ at, events }, ['Sunna', 'Soldier11', 'Piper'], {
    Sunna: { mindscape },
  }).sunna!
}
it('shares a single mark, gates each stage and gives only the last qualifying attacker credit', () => {
  const opening = [
    mark,
    event('hit', 0.5, 'Piper'),
    hit(0.5, 'Sunna'),
    hit(0.5),
    hit(0.99),
    hit(1, 'Soldier11'),
  ]
  expect(replay(0, 1, ...opening).mark).toMatchObject({
    stage: 3,
    readyIn: 0.5,
  })
  const result = replay(
    0,
    2,
    ...opening,
    hit(1.5),
    hit(1.5, 'Soldier11'),
    damage(2)
  )
  expect(result.mark).toBeUndefined()
  expect(result.detonations).toMatchObject([{ actor: 'Piper', at: 1.5 }])
  expect(result.defReductionRemaining).toEqual([])
  expect(() =>
    replay(0, 2, ...opening, hit(1.5), damage(2, 'Soldier11'))
  ).toThrow(/triggering Agent/)
})
it('uses M2 initial stage without a Veil and promotes a live mark on Stun', () => {
  expect(replay(1, 1, mark, hit(0.5), hit(1)).detonations).toHaveLength(0)
  expect(replay(2, 1, mark, hit(0.5), hit(1)).detonations).toHaveLength(1)
  expect(
    replay(0, 1, mark, stun, hit(0.49), hit(0.5)).detonations
  ).toMatchObject([{ at: 0.5 }])
  expect(replay(0, 1, stun, event('stunEnd'), mark, hit(1)).mark?.stage).toBe(2)
})
it('expires at the boundary, refreshes on field and cannot bank duplicate marks', () => {
  expect(replay(0, 12, stun, mark, hit(12)).detonations).toEqual([])
  const events = [stun, mark, event('sunnaIn', 11), event('sunnaOut', 20)]
  expect(replay(0, 32, ...events).mark).toBeUndefined()
  expect(replay(0, 32, ...events, hit(31), hit(32)).detonations).toHaveLength(1)
  expect(
    replay(0, 2, stun, mark, mark, hit(1), hit(2)).detonations
  ).toHaveLength(1)
})
it('adds M1 stacks only for confirmed damage and expires them separately', () => {
  const events = [
    stun,
    mark,
    hit(1),
    damage(2),
    event('applyGaze', 3),
    hit(4),
    damage(5),
  ]
  expect(replay(1, 5, ...events)).toMatchObject({
    defReductionRemaining: [37, 40],
    detonations: [{ priorStacks: 0 }, { priorStacks: 1 }],
  })
  expect(replay(1, 42, ...events).defReductionRemaining).toEqual([3])
  expect(replay(1, 45, ...events).defReductionRemaining).toEqual([])
  const capped = [
    ...events,
    event('applyGaze', 6),
    hit(7),
    damage(7),
    event('applyGaze', 9),
    hit(10),
    damage(10),
  ]
  expect(replay(1, 12, ...capped)).toMatchObject({
    defReductionStacks: 3,
    defReductionRemaining: undefined,
  })
  expect(replay(1, 42, ...capped).defReductionStacks).toBeUndefined()
  expect(replay(1, 47, ...capped).defReductionRemaining).toEqual([3])
  expect(() => replay(1, 5, ...events, damage(5))).toThrow(/once/)
})
it('spends one Claw for a focused self-trigger and cannot spend it again', () => {
  const self = [stun, ex, mark, hit(1, 'Sunna')]
  expect(replay(5, 1, ...self).detonations).toEqual([])
  expect(replay(6, 1, ...self, damage(1, 'Sunna')).mark).toBeUndefined()
  const claw = event('anomalyApplied', 0, 'Piper')
  const result = replay(
    6,
    2,
    claw,
    ...self,
    damage(1, 'Sunna'),
    hit(1.25),
    hit(2, 'Sunna'),
    damage(2, 'Sunna')
  )
  expect(result).toMatchObject({
    claws: 0,
    spent: 1,
    mark: undefined,
    detonations: [{ actor: 'Sunna', reapplied: true }, { actor: 'Sunna' }],
  })
  expect(
    replay(6, 8, claw, stun, ex, mark, hit(8, 'Sunna'), hit(8), damage(8))
  ).toMatchObject({
    claws: 1,
    spent: 0,
    detonations: [{ actor: 'Piper', focused: false }],
  })
})
it('separates a launch from a landed mark and respects cooldown, field and cap', () => {
  const claw = event('anomalyApplied')
  const launch = event('bubblegumLaunch')
  for (const events of [[], [claw, mark], [claw, event('sunnaIn')]])
    expect(() => replay(0, 0, ...events, launch)).toThrow(/Claw/)
  expect(
    replay(
      0,
      10,
      claw,
      launch,
      event('anomalyApplied', 9, 'Piper'),
      event('anomalyApplied', 10)
    )
  ).toMatchObject({ claws: 1, spent: 1, mark: undefined })
  expect(
    replay(0, 0, claw, event('sunnaUltimate'), event('ultimateHeavy'))
  ).toMatchObject({ claws: 6, ultimateRemaining: 0 })
  expect(() => replay(0, 1, event('ultimateHeavy'))).toThrow(/sunnaUltimate/)
})
it('charges M2 only inside any Veil, keeping partial seconds across gaps and ignoring extensions', () => {
  const events = [
    event('activate', 0, 'Lucia'),
    event('extend', 1, 'Lucia'),
    event('end', 6, 'Lucia'),
    event('activate', 10),
    event('activate', 11, 'Lucia'),
    event('bubblegumLaunch', 12),
  ]
  const read = (at: number, mindscape = 2) =>
    replayVeils({ at, events }, ['Sunna', 'Lucia'], { Sunna: { mindscape } })
      .sunna!
  expect(read(13)).toMatchObject({ claws: 5, veilCharge: 9 })
  expect(read(14)).toMatchObject({ claws: 6, veilCharge: 0 })
  expect(read(14, 1)).toMatchObject({ claws: 5, veilCharge: 0 })
  expect(read(100)).toMatchObject({ claws: 6, veilCharge: 7 })
})
it('keeps Chord, Focused Creation and the Ultimate buff on separate clocks', () => {
  const ult = event('sunnaUltimate')
  const photo = event('photography', 3)
  expect(replay(3, 0, ult).ultimateRemaining).toBe(0)
  expect(replay(4, 0, ult)).toMatchObject({ ultimateRemaining: 60, claws: 0 })
  expect(replay(5, 0, ex).focusRemaining).toBe(0)
  expect(replay(6, 8, ult, ex, photo)).toMatchObject({
    chordRemaining: 32,
    focusRemaining: 3,
    ultimateRemaining: 52,
  })
  expect(replay(6, 60, ult, ex, photo)).toMatchObject({
    chordRemaining: 0,
    focusRemaining: 0,
    ultimateRemaining: 0,
  })
  expect(() => replay(6, 3, ex, photo, photo)).toThrow(/once/)
  expect(() => replay(6, 40, ex, event('photography', 40))).toThrow(/once/)
  expect(() => replay(6, 0, event('bubblegumBarrage', 0, 'Piper'))).toThrow(
    /actor/
  )
  expect(() => replayVeils({ at: 0, events: [hit(0)] }, ['Piper'], {})).toThrow(
    /Sunna/
  )
})
