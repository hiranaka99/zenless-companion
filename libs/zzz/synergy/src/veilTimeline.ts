import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { abilityGate, type Progression } from './requirements'

import { sunnaEvents, sunnaTimeline } from './sunnaTimeline'

// ZZZ 3.4, HakushinData c89ce79. The line numbers also supply the static
// synergy registry. See libs/zzz/docs/combat-events.md for the source links.
type Zone = 'wellspring' | 'delusionReprise' | 'coldBlooded' | 'verdict'
type Source = { zone: Zone; duration: number; line: number; prolong?: boolean }
export const veilSources: Partial<Record<CharacterKey, Source>> = {
  Aria: { zone: 'delusionReprise', duration: 30, line: 1335 },
  Cissia: { zone: 'coldBlooded', duration: 30, line: 1013 },
  Lucia: { zone: 'wellspring', duration: 40, line: 1741, prolong: true },
  NangongYu: { zone: 'delusionReprise', duration: 30, line: 1014 },
  Sunna: { zone: 'delusionReprise', duration: 40, line: 706 },
  YeShunguang: { zone: 'verdict', duration: 16, line: 2572 },
  Yidhari: { zone: 'wellspring', duration: 30, line: 1232, prolong: true },
  Zhao: { zone: 'wellspring', duration: 40, line: 1625 },
}

export const veilEventTypes = [
  'activate',
  'extend',
  'extendEx',
  'extendUltimate',
  'end',
  'enterVerdict',
  'leaveVerdict',
  'pauseVerdict',
  'resumeVerdict',
  'hit',
  'physicalExHit',
  ...sunnaEvents,
] as const
export type VeilEvent = {
  type: (typeof veilEventTypes)[number]
  actor: CharacterKey
  at: number
  stunMultiplier?: number
}
export type VeilTimeline = { at: number; events: readonly VeilEvent[] }
type Active = {
  zone: Zone
  actor: CharacterKey
  endsAt: number
  pausedAt?: number
}
type Entry = { at: number; stunMultiplier: number; counterpointActive: boolean }

/** Replay one squad and one enemy. Times use seconds and half-open windows.
 * Events at the same instant resolve in input order after natural expiry.
 * The caller supplies complete entry multipliers, including any debuffs.
 */
export function replayVeils(
  timeline: VeilTimeline,
  members: readonly CharacterKey[],
  progression: Progression
) {
  const sunna = members.includes('Sunna')
    ? sunnaTimeline(progression.Sunna?.mindscape ?? 0)
    : undefined
  const zones = new Map<Zone, Active>()
  const started = new Map<CharacterKey, number>()
  const triggered = new Map<CharacterKey, number>()
  const physical = new Map<CharacterKey, { stacks: number; until: number }>()
  let entry: Entry | undefined
  let lastExit = Number.NEGATIVE_INFINITY
  let counterpointUntil = Number.NEGATIVE_INFINITY
  let lastDecibels = Number.NEGATIVE_INFINITY
  const resources: {
    at: number
    source: CharacterKey
    effect: 'decibels' | 'fandomPower' | 'swordForce' | 'bearer'
    amount: number
  }[] = []
  const eligible = (agent: CharacterKey) =>
    members.includes(agent) &&
    abilityGate(agent, members, progression).eligible === true
  const counterpointEligible = eligible('Sunna')
  const swordForce = eligible('YeShunguang')
  const fandom = eligible('Aria')
  const luciaM4 =
    members.includes('Lucia') && (progression.Lucia?.mindscape ?? 0) >= 4
  function remove(zone: Zone, at: number) {
    zones.delete(zone)
    if (zone === 'verdict') entry = undefined
    lastExit = Math.max(lastExit, at)
  }
  function advance(at: number) {
    // Accumulate time inside any Veil once, up to the last natural expiry.
    if (sunna) {
      let until = previous
      for (const z of zones.values())
        until = Math.max(
          until,
          z.pausedAt === undefined ? Math.min(at, z.endsAt) : at
        )
      sunna.advance(at, until - previous)
    }
    for (const z of zones.values())
      if (z.pausedAt === undefined && z.endsAt <= at) remove(z.zone, z.endsAt)
  }
  let previous = 0
  for (const event of timeline.events) {
    const { at, type, actor, stunMultiplier } = event
    if (at < previous || at > timeline.at)
      throw new Error(
        'Use chronological events at or before the evaluation time.'
      )
    if (!members.includes(actor))
      throw new Error('Every event actor must belong to this squad.')
    if (type !== 'enterVerdict' && stunMultiplier !== undefined)
      throw new Error('Only enterVerdict accepts a Stun multiplier.')
    advance(at)
    previous = at
    const sunnaEvent = sunnaEvents.some((name) => type === name)
    if (sunnaEvent) {
      if (!sunna)
        throw new Error('These combat events require Sunna in the squad.')
      sunna.event(event)
    }
    if (
      type === 'hit' ||
      type === 'physicalExHit' ||
      type === 'applyGaze' ||
      type === 'gazeHeavyHit' ||
      type === 'gazeDamage'
    ) {
      if (zones.has('delusionReprise') && counterpointEligible)
        counterpointUntil = at + 40
      if (type === 'physicalExHit') {
        const prior = physical.get(actor)
        const stacks = prior && at < prior.until ? prior.stacks : 0
        physical.set(actor, { stacks: Math.min(2, stacks + 1), until: at + 40 })
      }
      continue
    }
    if (sunnaEvent) continue
    const source = veilSources[actor]
    if (!source) throw new Error('This actor has no modeled Ether Veil.')
    const { zone, duration, prolong } = source
    const active = zones.get(zone)
    const skillExtension = type === 'extendEx' || type === 'extendUltimate'
    if (skillExtension && actor !== 'Lucia')
      throw new Error('Only Lucia has these Wellspring extensions.')
    if (type === 'activate' || type === 'extend' || skillExtension) {
      const extending = !!(active && prolong)
      if ((type !== 'activate') !== extending)
        throw new Error(
          extending
            ? 'Use extend for a repeated Wellspring from this actor.'
            : 'This actor cannot extend the current Veil.'
        )
      if (!extending) {
        if (active) remove(zone, at)
        started.set(actor, at)
        sunna?.activated()
        if (swordForce && actor !== 'YeShunguang')
          resources.push({
            at,
            source: actor,
            effect: zones.has('verdict') ? 'bearer' : 'swordForce',
            amount: 3,
          })
        if (fandom)
          resources.push({
            at,
            source: actor,
            effect: 'fandomPower',
            amount: 4,
          })
      }
      if (luciaM4 && at >= lastDecibels + 15) {
        resources.push({ at, source: actor, effect: 'decibels', amount: 100 })
        lastDecibels = at
      }
      triggered.set(actor, at)
      // One zone per identity. Its most recent actor supplies its single
      // squad bonus. The previous actor's personal timers keep ticking.
      const added =
        type === 'extendEx' ? 16 : type === 'extendUltimate' ? 32 : duration
      const endsAt = extending
        ? Math.min(at + 300, active.endsAt + added)
        : at + duration
      zones.set(zone, { zone, actor, endsAt })
      continue
    }
    if (!active || active.actor !== actor)
      throw new Error('The event requires a live Veil from this actor.')
    if (type === 'end') {
      remove(zone, at)
      continue
    }
    if (zone !== 'verdict')
      throw new Error('Verdict events require YeShunguang.')
    switch (type) {
      case 'enterVerdict':
        if (entry || stunMultiplier === undefined || stunMultiplier < 100)
          throw new Error(
            'Enter Verdict once with the full Stun multiplier in percent (at least 100).'
          )
        entry = {
          at,
          stunMultiplier,
          counterpointActive: at < counterpointUntil,
        }
        break
      case 'leaveVerdict':
        if (!entry) throw new Error('The enemy has not entered Verdict.')
        entry = undefined
        break
      case 'pauseVerdict':
        if (active.pausedAt !== undefined)
          throw new Error('Verdict is already paused.')
        active.pausedAt = at
        break
      case 'resumeVerdict':
        if (active.pausedAt === undefined)
          throw new Error('Verdict is not paused.')
        active.endsAt += at - active.pausedAt
        delete active.pausedAt
        break
    }
  }
  const { at } = timeline
  advance(at)
  const active = [...zones.values()].map(
    ({ zone, actor, endsAt, pausedAt }) => ({
      zone,
      actor,
      remaining: endsAt - (pausedAt ?? at),
      paused: pausedAt !== undefined,
    })
  )
  const since = (times: Map<CharacterKey, number>, actor: CharacterKey) =>
    at - (times.get(actor) ?? Number.NEGATIVE_INFINITY)
  const effects = members.map((actor) => {
    const trigger = since(triggered, actor)
    const stacks = physical.get(actor)
    return {
      actor,
      dreamlitHearth: trigger < 45,
      halfSugarBunny: trigger < 60,
      cloudcleaveRadiance: since(started, actor) < 40,
      whiteWaterActivation: trigger < 30,
      thoughtbop: stacks && at < stacks.until ? stacks.stacks : 0,
    }
  })
  return {
    at,
    active,
    entry,
    resources,
    sunna: sunna?.report(at),
    effects,
    counterpointEligible,
    counterpoint: at < counterpointUntil,
    zhaoAtk: since(started, 'Zhao') < 50,
    erudition:
      (progression.Yidhari?.mindscape ?? 0) >= 6 &&
      since(triggered, 'Yidhari') < 30,
    whiteWaterPresence: !!zones.size || at < lastExit + 15,
  }
}
