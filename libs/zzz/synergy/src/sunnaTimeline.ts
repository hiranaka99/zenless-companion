import type { CharacterKey } from '@zenless-companion/zzz/consts'
import dm from '@zenless-companion/zzz/stats/char/Sunna'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import type { VeilEvent } from './veilTimeline'

// ZZZ 3.4. Pinned skill text, hit predicates and timing in docs/sunna-events.md.
export const sunnaEvents = [
  'bubblegumBarrage',
  'photography',
  'sunnaUltimate',
  'ultimateHeavy',
  'sunnaIn',
  'sunnaOut',
  'bubblegumLaunch',
  'applyGaze',
  'anomalyApplied',
  'stunStart',
  'stunEnd',
  'gazeHeavyHit',
  'gazeDamage',
] as const

export function canTriggerGaze(key: CharacterKey) {
  const { specialty } = getCharacterMeta(key)
  return specialty === 'anomaly' || specialty === 'attack'
}

type Mark = { stage: number; readyAt: number; expiresAt: number }
type Detonation = {
  actor: CharacterKey
  at: number
  focused: boolean
  priorStacks: number | undefined
  damageAt?: number
  reapplied?: boolean
}

// One primary enemy, initially unmarked. Only explicitly observed qualifying
// heavy hits advance Gaze. Generic hits and the Gaze bullets never recurse.
export function sunnaTimeline(mindscape: number) {
  let mark: Mark | undefined
  let onField = false
  let stunned = false
  let claws = 0
  let spent = 0
  let anomalyReady = 0
  let veilCharge = 0
  let chordUntil = 0
  let focusUntil = 0
  let ultimateUntil = 0
  let photographyAvailable = false
  let heavyAvailable = false
  // MultipleRefresh does not identify which timer is refreshed at the cap.
  // Keep the possible expiry lists until they agree again. A timeline has
  // at most 64 events and each stack requires a trigger and a confirmation.
  let timers: number[][] = [[]]
  function stackCount() {
    const count = timers[0].length
    return timers.every((ends) => ends.length === count) ? count : undefined
  }
  function addStack(at: number) {
    const next = new Map<string, number[]>()
    for (const ends of timers) {
      const remaining =
        ends.length < dm.m1.max_stacks
          ? [ends]
          : ends.map((_, i) => ends.filter((_, j) => i !== j))
      for (const kept of remaining) {
        const updated = [...kept, at + dm.m1.duration]
        next.set(updated.join(','), updated)
      }
    }
    timers = [...next.values()]
  }
  const detonations: Detonation[] = []

  function grant(amount: number) {
    claws = Math.min(6, claws + amount)
  }
  function spend() {
    claws--
    spent++
  }
  function apply(at: number) {
    // Unique modifier. A second application cannot bank a second mark.
    mark ??= {
      stage: stunned ? 3 : mindscape >= 2 ? 2 : 1,
      readyAt: at + 0.5,
      expiresAt: at + 12,
    }
  }
  function advance(at: number, veilSeconds: number) {
    if (mindscape >= 2) {
      veilCharge += veilSeconds
      grant(Math.floor(veilCharge / 10))
      veilCharge %= 10
    }
    if (mark && onField) mark.expiresAt = at + 12
    if (mark && at >= mark.expiresAt) mark = undefined
    timers = timers.map((ends) => ends.filter((end) => end > at))
  }
  function event({ type, actor, at }: VeilEvent) {
    switch (type) {
      case 'anomalyApplied':
        if (at >= anomalyReady) {
          grant(1)
          anomalyReady = at + 10
        }
        return
      case 'stunStart':
        stunned = true
        if (mark) mark.stage = 3
        return
      case 'stunEnd':
        stunned = false
        return
      case 'gazeHeavyHit': {
        const focused = at < focusUntil
        if (!canTriggerGaze(actor) && !(actor === 'Sunna' && focused)) return
        if (!mark || at < mark.readyAt) return
        if (mark.stage < 3) {
          mark.stage++
          mark.readyAt = at + 0.5
          return
        }
        detonations.push({ actor, at, focused, priorStacks: stackCount() })
        mark = undefined
        return
      }
      case 'gazeDamage': {
        const trigger = detonations.find(
          (d) => d.actor === actor && d.damageAt === undefined
        )
        if (!trigger)
          throw new Error(
            'Confirm Gaze damage once per detonation by its triggering Agent.'
          )
        trigger.damageAt = at
        if (mindscape >= 1) addStack(at)
        // Summer_UniqueSkill.OnHitOther checks Sunna's own Attack bullet.
        if (actor === 'Sunna' && trigger.focused && claws > 0) {
          spend()
          apply(at)
          trigger.reapplied = true
        }
        return
      }
    }
    if (actor !== 'Sunna')
      throw new Error(`${type} requires Sunna as the actor.`)
    switch (type) {
      case 'bubblegumBarrage':
        chordUntil = at + dm.core.duration
        photographyAvailable = true
        if (mindscape >= 6) focusUntil = at + dm.m6.duration
        break
      case 'photography':
        if (!photographyAvailable || at >= chordUntil)
          throw new Error(
            'Use Photography once per active Bubblegum Barrage window.'
          )
        photographyAvailable = false
        if (mindscape >= 6) focusUntil = at + dm.m6.duration
        break
      case 'sunnaUltimate':
        heavyAvailable = true
        if (mindscape >= 4) ultimateUntil = at + dm.m4.duration
        break
      case 'ultimateHeavy':
        if (!heavyAvailable)
          throw new Error('Use ultimateHeavy once after sunnaUltimate.')
        heavyAvailable = false
        grant(6)
        break
      case 'sunnaIn':
      case 'sunnaOut':
        onField = type === 'sunnaIn'
        break
      case 'bubblegumLaunch':
        if (onField || mark || !claws)
          throw new Error(
            'Bubblegum needs off-field Sunna, no mark and a Claw Sharpener.'
          )
        spend()
        break
      case 'applyGaze':
        apply(at)
        break
    }
  }
  function report(at: number) {
    return {
      onField,
      stunned,
      claws,
      spent,
      veilCharge,
      detonations,
      mark: mark && {
        stage: mark.stage,
        readyIn: Math.max(0, mark.readyAt - at),
        remaining: mark.expiresAt - at,
      },
      defReductionStacks: stackCount(),
      defReductionRemaining: timers.every(
        (ends) => ends.join(',') === timers[0].join(',')
      )
        ? timers[0].map((end) => end - at)
        : undefined,
      chordRemaining: Math.max(0, chordUntil - at),
      focusRemaining: Math.max(0, focusUntil - at),
      ultimateRemaining: Math.max(0, ultimateUntil - at),
    }
  }
  return { advance, event, report, activated: () => grant(2) }
}
