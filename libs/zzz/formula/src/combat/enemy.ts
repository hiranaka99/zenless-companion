import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { flavors } from '../data/char/yuzuhaFlavorMatch'
import type { FormulaRef } from '../persistence'
import { type AttackingBangboo, bangbooHits } from './bangboo'
import { damageRef, skillOfRow } from './damageRef'
import { trackEmbermark } from './embermark'
import type { KitReward } from './kitResources'
import {
  type Bar,
  type Builder,
  barOf,
  type Dealt,
  fromBuildup,
  type Gauge,
  gaugeOf,
  isSparkles,
  isTintedCyclone,
  luminize,
  maxVibrato,
  maxVoidflares,
  type Reaction,
  type Suffered,
  specialLuminize,
  vibrato as vibratoAbloom,
  vortex,
} from './reactions'
import type {
  AnomalyStrength,
  CombatEvent,
  CombatRecord,
  CombatResource,
  HitResult,
} from './replay'
import type { ScheduledEvent } from './rotation'

/** What it takes to Stun an enemy and to inflict Attribute Anomalies */
export type Enemy = {
  /**
   * Daze that Stuns the enemy. None builds up during a Stun. If it is infinite,
   * the enemy is Stunned whenever the played events say so.
   */
  daze: number
  /** How long a Stun lasts that no kit makes longer */
  stunMs: number
  /**
   * Buildup that each Anomaly of an attribute needs, as in game, from the first
   * one on. The last value stays.
   */
  buildup: Record<'physical' | 'wind' | 'other', readonly number[]>
  /** Members who can switch in with a Chain Attack during each Stun */
  chainAttacks: number
  /**
   * How often an attack gives the chance to answer it, outside of Stuns. A
   * member can parry it, or dodge and counter
   */
  attackEveryMs: number
  /** How often one of them can be parried */
  parryEveryMs: number
  /** It attacks by itself, next to what a rotation plays */
  bangboo?: AttackingBangboo
}

/** The rows of a boss in the game's table */
const usualBuildup = [
  3000, 3060, 3121, 3183, 3246, 3310, 3376, 3443, 3511, 3581,
]
const physicalBuildup = [
  3600, 3672, 3745, 3819, 3895, 3972, 4051, 4132, 4214, 4298,
]
/** The first two Windswepts come sooner. */
const windBuildup = [1500, 2700, ...usualBuildup.slice(2)]
/** What Deadly Assault makes of them */
const needed = (row: readonly number[]) => row.map((value) => value * 1.25)

/**
 * Newborn Dead End Butcher in Deadly Assault, the enemy of all recorded fights.
 * In 135 of them, 17,583 Daze came before every Stun and buildup had these
 * steps. All 1,715 Stuns of 478 fights had 12s that stand still for a second at
 * their start and at each of three chances for a Chain Attack. Some of these
 * overlap, so most lasted about 16.1s without the kits that make them longer.
 * https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/FileCfg/MonsterElementAbnormalTemplateTb.json#L583-L757
 * https://assets.analytics.moe/runs/run_1793285730303_yqd51zn
 */
export const recordedEnemy: Enemy = {
  daze: 17582.7,
  stunMs: 16100,
  buildup: {
    physical: needed(physicalBuildup),
    wind: needed(windBuildup),
    other: needed(usualBuildup),
  },
  // Never more than this in 402 of 403 Stuns with a listed switch
  chainAttacks: 3,
  // Outside of Stuns, players answered 5,642 attacks in 495 fights of about three
  // minutes and parried 4,200 of them.
  attackEveryMs: 10700,
  parryEveryMs: 14300,
}

/** What the builds of a squad do to the Anomalies on an enemy */
export type SquadAnomalies = {
  mindscapes: ReadonlyMap<CharacterKey, number>
  /** How long the Anomaly of a member lasts, in milliseconds */
  lasts: (gauge: Gauge, by: CharacterKey) => number
  /** Whether the member's build has this damage */
  deals: (dealt: Dealt) => boolean
  reactions: readonly { actor: CharacterKey; reaction: Reaction }[]
  /** What Anomalies and Abloom give the members' kits */
  rewards?: readonly { owner: CharacterKey; reward: KitReward }[]
}

const usualMs = (gauge: Gauge) =>
  gauge === 'wind' ? 30000 : gauge === 'frost' ? 20000 : 10000
/** Without builds, everything lasts as long as usual and nothing reacts. */
const noSquad: SquadAnomalies = {
  mindscapes: new Map(),
  lasts: usualMs,
  deals: () => true,
  reactions: [],
}

/** The first one comes at once, so an undisturbed Burn has 20. */
const burnTickMs = 500
/**
 * Shock and Corruption deal damage when an attack hits. In 78 recorded fights,
 * Shock did so at most once a second, and only for heavy attacks and Vivian's
 * Prophecy. All 153 Shocks that came with a Disorder and all 57 with a Vortex
 * also dealt it at once. Corruption took 0.5s to 1.5s, however often the enemy was hit and
 * with whatever attack. Nothing in the game's files says why, so this is the
 * time that gives the recorded number of hits.
 */
const hitTicks: Partial<
  Record<
    Gauge,
    { everyMs: number; atOnce?: true; on?: (event: HitEvent) => boolean }
  >
> = {
  electric: {
    everyMs: 1000,
    atOnce: true,
    on: ({ heavy, formula }) => !!heavy || formula.name === 'core_prophecy_dmg',
  },
  ether: { everyMs: 900 },
}

/**
 * Corruption deals no damage while Remielle uses these, whoever hits the enemy.
 * In 32 recorded fights, 6 of their hits came with it, and about 416 would have
 * at the usual rate. Shock and Burn go on. This is how long after a hit that
 * lasts. Fleeting Grace follows the other two.
 */
const quietMs = ({ formula: { name }, heavy }: HitEvent) =>
  name.startsWith('AssistFlowerFeatherDance')
    ? 2500
    : /^(UltimateDazzlingCurtainCall|BasicAttackFleetingGrace)/.test(name)
      ? heavy
        ? 300
        : 800
      : 0

/**
 * Once the bar is full, the Anomaly waits for the next heavy attack of its
 * attribute. In 135 recorded fights, the first one that came gave 92% of 1,450
 * Anomalies, sometimes a minute later. These attacks also inflict Anomalies,
 * although they don't count as heavy.
 */
const inflicts =
  /^(core_afterburn_dmg|EXSpecialAttackIntenseHeatTossingMethod|UltimateGloriousInferno|QuickAssistFrostwingGuard|DodgeCounterWingbladeReverb|BasicAttackEnthusiasticDrillsBurstMode|AssistFollowUpHammerBell|BasicAttackHighPressureSpike_2)/
/**
 * Heavy attacks that inflict an Anomaly although their Agent has left the field.
 * With a full bar, 1,156 of 1,558 did in 480 recorded fights, but only 10 of
 * 1,573 others. Those of Wind Agents do too.
 */
const inflictsOffField =
  /^(BasicAttack(Featherbloom|FlutteringFrockSuspension|AdorableExplosiveImpact|PurifyingFlame|MoonHunter|MixedFlameBlend)|EXSpecialAttackTheUnbearableWeightOfLove|DodgeCounterEtiquetteManual|SweepingCyclone)/

/** Kafka's attacks whose last hit inflicts nothing on an enemy with Shock */
const sparesShock =
  /^(EXSpecialAttackNocturneHuntRecitative|BasicAttackDiscordantEcho)/

/**
 * After a Disorder, no Anomaly follows within this time, however full its bar is.
 * In 480 recorded fights, 95% of 988 heavy attacks on a full bar did nothing
 * then. Windswept doesn't wait, and Vortex doesn't make others wait.
 * https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/FileCfg/MonsterElementAbnormalTemplateTb.json#L589
 */
const afterDisorderMs = 3000
/**
 * These don't wait: 92 of 96 hits of Ultimates and 21 of 27 of
 * Nangong Yu's Chain Attack
 */
const waitsForNothing = /^(Ultimate|ChainAttackCometGravity)/

/**
 * Disorder counts the time left in whole seconds, or half seconds if its
 * Anomaly ticks that often.
 */
const elapsed = (ms: number, gauge: Gauge) => {
  const step = gauge === 'fire' || gauge === 'ether' ? 500 : 1000
  return Math.ceil(ms / step) * step
}

/** The formulas count buildup in hundreds. */
const buildupUnit = 100

/** A member's buildup, and the sum of their strength times that buildup */
type Built = { amount: number; strength?: number[] }
type Buildup = {
  built: Map<CharacterKey, Built>
  amount: number
  /** Anomalies before this one */
  count: number
  fullAt?: number
}

/**
 * In 311 of 380 recorded Anomalies that two or more Agents built up, all damage
 * counted for the one who did most of it, with everyone's stats mixed.
 * https://assets.analytics.moe/runs/run_1796913752632
 */
function builderOf(
  built: ReadonlyMap<CharacterKey, Built>,
  gauge: Gauge
): Builder | undefined {
  // Some Agents have a few hits of another attribute. The formulas only know
  // the Anomaly of their own.
  const [main] = [...built]
    .filter(([owner]) => gaugeOf(owner) === gauge)
    .sort(([, a], [, b]) => b.amount - a.amount)
  if (!main) return undefined
  const known = [...built.values()].filter(({ strength }) => strength)
  const total = known.reduce((sum, { amount }) => sum + amount, 0)
  return {
    owner: main[0],
    ...(total && {
      strength: known[0].strength!.map(
        (_, i) => known.reduce((sum, b) => sum + b.strength![i], 0) / total
      ),
    }),
  }
}

/** Every teammate gets this part of all Decibels that a member gains. */
export const decibelsForTeammates = 0.5
/** For the member who causes it. An Anomaly gives this much only on a boss. */
const decibels = { anomaly: 170, disorder: 85, stun: 20 }

/** A Stun has this much time, without what stops it */
const stunTimeMs = 12000
/** The last chance for a Chain Attack, which comes after nearly all Totalizes */
const lastChanceMs = 1000
/** What Hugo leaves for each second that is left of the Stun he ends */
const dazeLeft = { perSecond: 0.05, most: 0.25 }

/**
 * How much more Daze an enemy with Assault takes, until another Anomaly replaces
 * it. The size is from the recorded fights, the game's file only has its name.
 * https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/JsonBytes/NewAbility/AvatarAbility/Player_IcePhysics_Resist.json#L138-L172
 */
const assaultDaze = 0.075

/**
 * How often Velina can gain Windbite from a Vortex, from Windswept with
 * Mindscape 2 and by spending it with Mindscape 6
 * https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1561.json
 */
const windbiteEveryMs = { vortex: 3000, windswept: 5000, spent: 6000 }

/**
 * The hits of the cyclone that follows Velina's Vortex, after how long and with
 * which part of their row. All 1,163 recorded ones are like this.
 */
const cyclones = {
  condensed: [0, 60, 180, 280, 370, 470, 560].map((ms, i) => ({
    row: 'CondensedCyclone_0',
    afterMs: 20 + ms,
    share: i === 6 ? 0.4 : 0.1,
  })),
  sweeping: Array.from({ length: 10 }, (_, i) => i).flatMap((i) =>
    ['SweepingCyclone_0', 'SweepingCyclone_1'].map((row) => ({
      row,
      afterMs: 1100 + 500 * i,
      share: 1,
    }))
  ),
}

/** Damage of an Anomaly, or of a reaction with one. No attack lands with it */
export const isAnomalyHit = ({ dim }: FormulaRef) =>
  dim === 'anomalyDmg' || dim === 'derivedDmg'

type HitEvent = Extract<CombatEvent, { type: 'hit' }>
type Active = {
  gauge: Gauge
  bar: Bar
  /** Nobody if the formulas don't know their Anomaly */
  by?: Builder
  from: number
  to: number
}

type OwnedReactions = SquadAnomalies['reactions']
/** The same attacks come again and again in a search. */
const causesOf = new WeakMap<
  OwnedReactions,
  Map<CharacterKey, Map<string, number[]>>
>()
/** Positions of the reactions that this attack can cause */
function causedBy(
  reactions: OwnedReactions,
  owner: CharacterKey,
  name: string
) {
  let squad = causesOf.get(reactions)
  if (!squad) causesOf.set(reactions, (squad = new Map()))
  let known = squad.get(owner)
  if (!known) squad.set(owner, (known = new Map()))
  const found = known.get(name)
  if (found) return found
  const causes = reactions.flatMap(({ actor, reaction }, index) => {
    const { row, by = [actor] } = reaction
    if (by !== 'squad' && !by.includes(owner)) return []
    const matches =
      row === 'any' ||
      (row === 'chain'
        ? name.startsWith('ChainAttack')
        : row.includes(name) || row.includes(skillOfRow(name)))
    return matches ? [index] : []
  })
  known.set(name, causes)
  return causes
}

/**
 * Follow the hits of a fight and report the Stuns and Anomalies that they cause,
 * the damage of those, and what they give. They start a millisecond after the
 * hit, so it doesn't profit from its own Stun.
 * @param counted The resources that count, from `countedResources`
 */
export function trackEnemy(
  { daze: maxDaze, stunMs, buildup, bangboo }: Enemy,
  counted: ReadonlySet<string> = new Set(),
  {
    mindscapes,
    lasts,
    deals,
    reactions,
    rewards = [],
  }: SquadAnomalies = noSquad
) {
  let daze = 0
  let stunnedUntil = 0
  let stuns = 0
  /** A Stun that the hits caused, and what a kit has added to it */
  let ownStun:
    | { event: { durationMs: number }; from: number; moreMs: number }
    | undefined
  const bars = new Map<Bar, Buildup>()
  /** When the latest Disorder was */
  let disorder = Number.NEGATIVE_INFINITY
  const waits = (gauge: Gauge, atMs: number, name: string) =>
    gauge !== 'wind' &&
    atMs < disorder + afterDisorderMs &&
    !waitsForNothing.test(name)
  /** Windswept stays while others come and go. */
  let windswept: Active | undefined
  let active: (Active & { ready: number }) | undefined
  const windbite = {
    points: 0,
    ready: { vortex: 0, windswept: 0, spent: 0 },
  }
  /** @returns whether Velina could gain a point */
  function gainWindbite(from: keyof typeof windbiteEveryMs, atMs: number) {
    if (atMs < windbite.ready[from]) return false
    windbite.points = Math.min(2, windbite.points + 1)
    windbite.ready[from] = atMs + windbiteEveryMs[from]
    return true
  }
  const velina = mindscapes.get('Velina')
  const attacksOf = bangboo && bangbooHits(bangboo, [...mindscapes.keys()])
  const sunbringer = mindscapes.get('Sunbringer')
  const embermark =
    sunbringer === undefined ? undefined : trackEmbermark(sunbringer)
  /**
   * Who built the Anomalies behind the latest Voidflares up. Remielle starts with
   * special ones from Mindscape 1 on. From Mindscape 4 on, she gets them again
   * once she has used them. Entering Phase Flow, which she does by leaving the
   * field, takes them and this chance away. All 15 recorded fights with these
   * Mindscapes began like that.
   * https://assets.analytics.moe/runs/run_1797375809967_socfzhu
   */
  let voidflares: (Builder | 'special')[] = []
  const remielle = mindscapes.get('Remielle') ?? 0
  const special = Array.from(
    { length: maxVoidflares },
    () => 'special' as const
  )
  if (remielle >= 1) voidflares = special
  let refills = remielle >= 4
  let hasRemielleEntered = false
  function clearSpecial(onField: CharacterKey) {
    if (onField === 'Remielle') hasRemielleEntered = true
    else if (hasRemielleEntered) {
      voidflares = voidflares.filter((by) => by !== 'special')
      refills = false
    }
  }
  /** Nangong Yu's stacks on a Stunned enemy, until they are cleared */
  let vibrato: number | undefined
  /** Those of her Mindscape 6, until the enemy is Stunned */
  let vibratoModified = 0
  let quietUntil = 0
  const modifies = (mindscapes.get('NangongYu') ?? 0) >= 6
  /** Yuzuha's Sweet Scare, and the Flavor Match since the first hit in it */
  let sweetScare: {
    to: number
    match?: { gauge: Gauge; bar: Bar; from: number }
  } = {
    to: 0,
  }
  const states = reactions.map(({ actor, reaction }) => ({
    actor,
    reaction,
    used: 0,
    ready: 0,
    stun: 0,
    left: 0,
    since: Number.NEGATIVE_INFINITY,
    last: Number.NEGATIVE_INFINITY,
    marked: false,
  }))

  const place = (
    dealt: readonly Dealt[],
    atMs: number,
    creditTo?: CharacterKey
  ): ScheduledEvent[] =>
    dealt
      .filter(deals)
      .map((d) => ({ type: 'hit', atMs, ...(creditTo && { creditTo }), ...d }))
  const deal = (
    { by }: Pick<Active, 'by'>,
    row: string,
    atMs: number,
    {
      from,
      ...more
    }: { from?: 'burn' | 'flare' } & Pick<Dealt, 'elapsedMs' | 'creditTo'> = {}
  ): ScheduledEvent[] =>
    // Sunbringer's Genesis Flare hits once where Burn ticks.
    !by || (from && (by.owner === 'Sunbringer') !== (from === 'flare'))
      ? []
      : [
          {
            type: 'hit',
            atMs,
            owner: by.owner,
            ...fromBuildup(by),
            formula: damageRef(by.owner, row),
            ...more,
          },
        ]
  const cyclone = (
    kind: keyof typeof cyclones,
    atMs: number
  ): ScheduledEvent[] =>
    cyclones[kind].map(({ row, afterMs, share }) => ({
      type: 'hit',
      atMs: atMs + afterMs,
      owner: 'Velina',
      formula: damageRef('Velina', row),
      share,
      heavy: true,
      automatic: true,
    }))
  const reward = (
    owner: CharacterKey,
    amount: number,
    atMs: number
  ): ScheduledEvent[] =>
    counted.has(`${owner}:decibels`)
      ? [
          {
            type: 'gain',
            atMs,
            owner,
            key: 'decibels',
            amount,
            teammates: decibelsForTeammates,
          },
        ]
      : []
  const kits = rewards
    .filter(({ owner, reward }) => counted.has(`${owner}:${reward.resource}`))
    .map((kit) => ({ ...kit, ready: 0 }))
  /** @param by Who caused it, for kits that only count their own */
  function rewardKits(
    cause: KitReward['for'][number],
    by: CharacterKey,
    atMs: number
  ): ScheduledEvent[] {
    return kits.flatMap((kit) => {
      const { resource, amount, everyMs = 0, own, for: causes } = kit.reward
      if (!causes.includes(cause) || (own && by !== kit.owner)) return []
      if (atMs < kit.ready) return []
      kit.ready = atMs + everyMs
      return [
        {
          type: 'gain',
          atMs,
          owner: kit.owner,
          key: resource,
          amount,
        } as const,
      ]
    })
  }
  /** Burn up to `until`. Later ticks need to know whether it was replaced. */
  function settle(until: number) {
    const events: ScheduledEvent[] = []
    if (active?.gauge !== 'fire') return events
    const end = Math.min(active.to, until)
    for (let at = active.from; at < end; at += burnTickMs)
      events.push(...deal(active, 'anomalyDmgInst', at, { from: 'burn' }))
    return events
  }
  /** What the enemy suffers from. Another Anomaly comes before Windswept */
  function suffered(atMs: number): Suffered | undefined {
    const now = [active, windswept].find((a) => a && atMs < a.to)
    if (!now?.by) return undefined
    const { gauge, by, from } = now
    return { gauge, by, elapsedMs: elapsed(Math.max(0, atMs - from), gauge) }
  }
  /** Nangong Yu clears Vibrato at four stacks or after the Stun. */
  function clearVibrato(atMs: number): ScheduledEvent[] {
    const now = suffered(atMs)
    if (!vibrato || !now) return []
    const events = place(vibratoAbloom(vibrato)(now), atMs + 1, 'NangongYu')
    vibrato = undefined
    return events
  }
  function modifyVibrato(stacks: number, atMs: number) {
    if (modifies && atMs >= stunnedUntil)
      vibratoModified = Math.min(maxVibrato, vibratoModified + stacks)
  }
  /** An Anomaly, Disorder or Abloom happened. */
  function addVibrato(atMs: number): ScheduledEvent[] {
    modifyVibrato(1, atMs)
    if (vibrato === undefined || atMs >= stunnedUntil) return []
    vibrato = Math.min(maxVibrato, vibrato + 1)
    return vibrato === maxVibrato ? clearVibrato(atMs) : []
  }

  /** Report the Flavor Match, which ends at the latest with this. */
  function endMatch(atMs: number): ScheduledEvent[] {
    const { match, to } = sweetScare
    if (!match) return []
    return [
      {
        type: 'effect',
        atMs: match.from,
        actor: 'Yuzuha',
        condition: 'flavorMatch',
        value: (flavors as readonly Gauge[]).indexOf(match.gauge) + 1,
        durationMs: Math.min(atMs, to) - match.from,
      },
    ]
  }

  /** The enemy gets an Anomaly. @param polarity It ignores buildup */
  function inflict(
    bar: Bar,
    gauge: Gauge,
    built: ReadonlyMap<CharacterKey, Built>,
    owner: CharacterKey,
    atMs: number,
    polarity = false
  ): ScheduledEvent[] {
    const at = atMs + 1
    const events = settle(atMs)
    const by = builderOf(built, gauge)
    const old = active && atMs < active.to ? active : undefined
    // Another Anomaly on a Windswept enemy is Vortex. It takes the other one
    // away at once, whichever came first, and Windswept stays.
    const inWind = windswept && atMs < windswept.to ? windswept : undefined
    const other = gauge === 'wind' ? old : inWind && { gauge, by, from: at }
    const isVortex = !!other
    const ticks = hitTicks[gauge]
    const [[builder] = [owner]] = [...built].sort(
      ([, a], [, b]) => b.amount - a.amount
    )
    const anomaly: Active = {
      gauge,
      bar,
      by,
      from: at,
      to: at + lasts(gauge, builder),
    }
    if (isVortex) {
      const windBy = (inWind ?? anomaly).by
      const spendsWindbite = windbite.points >= 2
      if (velina !== undefined && windBy?.owner === 'Velina') {
        if (spendsWindbite) {
          windbite.points = 0
          if (velina >= 6) gainWindbite('spent', atMs)
          events.push(...cyclone('sweeping', at))
        } else if (gainWindbite('vortex', atMs))
          events.push(...cyclone('condensed', at))
      }
      const elapsedMs =
        gauge === 'wind' ? elapsed(at - other.from, other.gauge) : 0
      if (windBy && other.by)
        events.push(
          ...place(
            vortex({ gauge: other.gauge, by: other.by, elapsedMs }, windBy, {
              withVelina: velina !== undefined,
              spendsWindbite,
            }),
            at
          )
        )
      events.push(
        ...reward(owner, decibels.disorder, at),
        ...rewardKits('vortex', builder, at),
        ...addVibrato(atMs)
      )
    } else if (old && (polarity || old.bar !== bar)) {
      disorder = atMs
      events.push(
        ...deal(old, `disorderDmgInst_${old.gauge}`, at, {
          elapsedMs: elapsed(atMs - old.from, old.gauge),
          // It counts for whoever built the new Anomaly up the most, in 343 of
          // 371 recorded Disorders.
          creditTo: builder,
        }),
        ...reward(owner, decibels.disorder, at),
        ...rewardKits('disorder', builder, at),
        ...addVibrato(atMs)
      )
    }
    events.push(
      {
        type: 'anomaly',
        atMs: at,
        actor: builder,
        attribute: gauge === 'frost' ? 'ice' : gauge,
        durationMs:
          isVortex && gauge !== 'wind' ? 1 : anomaly.to - anomaly.from,
      },
      ...reward(owner, decibels.anomaly, at),
      ...rewardKits('anomaly', builder, at),
      ...rewardKits(gauge, builder, at)
    )
    if (gauge === 'wind') {
      if (velina !== undefined && velina >= 2 && builder === 'Velina')
        gainWindbite('windswept', atMs)
      windswept = anomaly
      active = undefined
    } else
      active = isVortex
        ? undefined
        : { ...anomaly, ready: at + (ticks?.atOnce ? ticks.everyMs : 0) }
    // Lumiflux Buildup isn't simulated. Remielle nearly always keeps some on
    // the enemy, so every Anomaly gives her a Voidflare.
    if (by) voidflares = [...voidflares, by].slice(-maxVoidflares)
    if (gauge === 'fire')
      events.push(...deal(anomaly, 'anomalyDmgInst', at, { from: 'flare' }))
    else if (!ticks || ticks.atOnce)
      events.push(...deal(anomaly, 'anomalyDmgInst', at))
    events.push(...addVibrato(atMs))
    return events
  }

  /**
   * Nothing builds up between a full bar and its Anomaly.
   * @param owner Without one, the buildup doesn't count for the damage
   */
  function fill(
    bar: Bar,
    gauge: Gauge,
    atMs: number,
    amount: number,
    owner?: CharacterKey,
    strength?: AnomalyStrength
  ): Buildup {
    const state: Buildup = bars.get(bar) ?? {
      built: new Map(),
      amount: 0,
      count: 0,
    }
    bars.set(bar, state)
    const { built } = state
    if (state.fullAt !== undefined) return state
    if (owner) {
      const known = built.get(owner)
      built.set(owner, {
        amount: (known?.amount ?? 0) + amount,
        ...(strength && {
          strength: strength.map(
            (value, i) => (known?.strength?.[i] ?? 0) + value * amount
          ),
        }),
      })
    }
    state.amount += amount
    const needs =
      gauge === 'physical' || gauge === 'wind' ? buildup[gauge] : buildup.other
    if (state.amount >= needs[Math.min(state.count, needs.length - 1)])
      state.fullAt = atMs
    return state
  }

  /** What built the Anomaly up that this attack inflicts, if it does */
  function burst(
    bar: Bar,
    gauge: Gauge,
    { built, count, fullAt }: Buildup,
    { atMs, owner, heavy, formula: { name } }: HitEvent,
    onField: CharacterKey
  ) {
    const starts = heavy
      ? owner === onField || gauge === 'wind' || inflictsOffField.test(name)
      : inflicts.test(name)
    if (!starts || fullAt === undefined || waits(gauge, atMs, name))
      return undefined
    if (
      active?.gauge === 'electric' &&
      atMs < active.to &&
      sparesShock.test(name)
    )
      return undefined
    bars.set(bar, { built: new Map(), amount: 0, count: count + 1 })
    return built
  }

  /** @param owner Without one, nobody gains Decibels for the Stun */
  function addDaze(
    amount: number,
    owner: CharacterKey | undefined,
    atMs: number
  ): ScheduledEvent[] {
    if (atMs < stunnedUntil) return []
    const hasAssault = active?.gauge === 'physical' && atMs < active.to
    daze += amount * (hasAssault ? 1 + assaultDaze : 1)
    if (daze < maxDaze) return []
    const at = atMs + 1
    const event = { type: 'stun' as const, atMs: at, durationMs: stunMs }
    const events = [
      event,
      ...(owner ? reward(owner, decibels.stun, at) : []),
      ...stun(at, stunMs),
    ]
    ownStun = { event, from: at, moreMs: 0 }
    for (const state of states) {
      const { reaction, marked } = state
      if (marked && 'stunMs' in reaction) prolongStun(reaction.stunMs)
      state.marked = false
    }
    return events
  }
  /** Only the longest of these counts. The event of the Stun changes with it */
  function prolongStun(ms: number) {
    if (!ownStun || ms <= ownStun.moreMs) return
    ownStun.event.durationMs += ms - ownStun.moreMs
    stunnedUntil += ms - ownStun.moreMs
    ownStun.moreMs = ms
  }
  /** @returns What the Stun causes */
  function stun(atMs: number, durationMs: number): ScheduledEvent[] {
    stunnedUntil = atMs + durationMs
    stuns++
    daze = 0
    if (!mindscapes.has('NangongYu')) return []
    vibrato = 0
    const now = vibratoModified ? suffered(atMs) : undefined
    const events = now
      ? place(
          vibratoAbloom(vibratoModified, 'vibratoModified')(now),
          atMs,
          'NangongYu'
        )
      : []
    vibratoModified = 0
    return [...events, ...(events.length ? addVibrato(atMs) : [])]
  }

  /**
   * What the Bangboo did since the last hit. Its buildup can fill a bar, and the
   * next attack of a member then inflicts the Anomaly.
   */
  function assist(atMs: number, onField: CharacterKey) {
    if (!attacksOf) return []
    const anomaly = [active, windswept].find((a) => a && atMs < a.to)
    const attacks = attacksOf(atMs, onField, anomaly?.gauge)
    if (!attacks.length) return []
    return attacks.flatMap((attack) => {
      const { attribute, buildup, daze } = attack
      fill(attribute, attribute, atMs, buildup)
      return addDaze(daze, undefined, atMs)
    })
  }

  /** What the kits let this attack do with the enemy's Anomaly */
  function react(event: HitEvent): ScheduledEvent[] {
    const { atMs, owner, formula, heavy, share = 1 } = event
    const at = atMs + 1
    const causes = causedBy(reactions, owner, formula.name)
    if (!causes.length) return []
    return causes.flatMap((index) => {
      const state = states[index]
      const { actor, reaction } = state
      const { row, uses, everyMs = 0, perStun } = reaction
      // One use of a skill hits again within this time.
      if (atMs - state.last > 3000) state.since = atMs
      state.last = atMs
      if (uses) {
        const isFirst = state.used < uses * 0.02
        state.used += share
        // Shares are rounded.
        const isLast = state.used >= uses * 0.98
        if (isLast) state.used = Math.max(0, state.used - uses)
        if (!(reaction.atStart ? isFirst : isLast)) return []
      } else if (!heavy && row !== 'any') return []
      if (atMs < state.ready) return []
      if (perStun) {
        if (atMs >= stunnedUntil) return []
        if (state.stun !== stuns) {
          state.stun = stuns
          state.left = perStun
        }
        if (!state.left) return []
      }
      if ('assault' in reaction) {
        state.ready = atMs + everyMs
        return inflict(
          'physical',
          'physical',
          new Map([[actor, { amount: 1 }]]),
          actor,
          atMs,
          true
        )
      }
      if ('sweetScareMs' in reaction) {
        const events = endMatch(at)
        sweetScare = { to: at + reaction.sweetScareMs }
        return events
      }
      if ('luminize' in reaction) {
        const dealt = voidflares.map((by) =>
          by === 'special'
            ? specialLuminize(reaction.luminize)
            : luminize(reaction.luminize, by)
        )
        if (reaction.spends) {
          voidflares = refills ? special : []
          refills = false
        }
        return place(dealt, at, actor)
      }
      if ('vibratoModified' in reaction) {
        modifyVibrato(reaction.vibratoModified, atMs)
        return []
      }
      if ('extends' in reaction) {
        if (active?.gauge === reaction.extends && atMs < active.to) {
          const more = Math.min(reaction.ms, at + reaction.capMs - active.to)
          // A Disorder counts the time that is left.
          active.from += Math.max(0, more)
          active.to += Math.max(0, more)
        }
        return []
      }
      const isStunned = atMs < stunnedUntil
      if ('stunMs' in reaction) {
        if (reaction.inWind && !(windswept && atMs < windswept.to)) return []
        if (reaction.before) state.marked ||= !isStunned
        else if (isStunned) prolongStun(reaction.stunMs)
        return []
      }
      if ('totalize' in reaction) {
        // The attack that Stuns the enemy comes too early.
        if (!isStunned || (ownStun && at <= ownStun.from)) return []
        const left = Math.min(
          stunTimeMs,
          Math.max(0, stunnedUntil - atMs - lastChanceMs)
        )
        if (reaction.endsStun && ownStun) {
          ownStun.event.durationMs = at - ownStun.from
          stunnedUntil = at
          ownStun = undefined
          if (reaction.totalize)
            daze =
              maxDaze *
              Math.min(dazeLeft.most, (left / 1000) * dazeLeft.perSecond)
        }
        return reaction.totalize
          ? [
              {
                type: 'effect',
                atMs: state.since - 1,
                actor,
                condition: reaction.totalize,
                value: Math.round(left / 1000),
                durationMs: at - state.since + 1,
              },
            ]
          : []
      }
      const now = suffered(atMs)
      const events = now ? place(reaction.deal(now), at, actor) : []
      if (!events.length) return []
      state.ready = atMs + everyMs
      state.left--
      return [
        ...events,
        ...(reaction.decibels ? reward(actor, reaction.decibels, at) : []),
        ...(events.some(isAbloom) ? rewardKits('abloom', actor, at) : []),
        ...addVibrato(atMs),
      ]
    })
  }

  return {
    /** @param onField The active member. Without it, the owner of the hit */
    hit(
      event: HitEvent,
      hit: HitResult,
      onField: CharacterKey = event.owner
    ): ScheduledEvent[] {
      const { atMs, owner, formula, creditTo = owner } = event
      clearSpecial(onField)
      const events = assist(atMs, onField)
      // Only Disorders have any.
      if (isAnomalyHit(formula))
        return [...events, ...addDaze(hit.daze ?? 0, creditTo, atMs)]
      const at = atMs + 1
      events.push(...(embermark?.hit(event, hit.damage) ?? []))
      if (vibrato !== undefined && atMs >= stunnedUntil) {
        events.push(...clearVibrato(atMs))
        vibrato = undefined
      }
      quietUntil = Math.max(quietUntil, atMs + quietMs(event))
      if (active && atMs < active.to && atMs >= active.ready) {
        const ticks = hitTicks[active.gauge]
        if (
          ticks &&
          (!ticks.on || ticks.on(event)) &&
          (active.gauge !== 'ether' || atMs >= quietUntil)
        ) {
          events.push(...deal(active, 'anomalyDmgInst', at))
          active.ready = atMs + ticks.everyMs
        }
      }
      events.push(...addDaze(hit.daze ?? 0, owner, atMs))
      const inSweetScare = atMs < sweetScare.to
      const { match } = sweetScare
      const sparkles = isSparkles(formula)
      const attribute = sparkles
        ? (inSweetScare && match?.gauge) || 'physical'
        : hit.attribute
      const gauge = (
        owner === 'Miyabi' && attribute === 'ice' ? 'frost' : attribute
      ) as Gauge | undefined
      // The active Agent's first hit of their own attribute decides. The bomb
      // that inflicts Sweet Scare comes before that.
      if (
        inSweetScare &&
        !match &&
        owner === onField &&
        gauge === gaugeOf(owner) &&
        !sparkles &&
        skillOfRow(formula.name) !== 'BasicAttackHardCandyShot'
      )
        sweetScare.match = { gauge, bar: barOf(owner, gauge), from: at }
      // Of 5,900 recorded hits in another attribute than their Agent's, none
      // built anything up, except for tinted cyclones with Mindscape 2.
      const tinted = isTintedCyclone(formula)
      const buildsUp =
        sparkles ||
        (tinted ? (mindscapes.get(owner) ?? 0) >= 2 : gauge === gaugeOf(owner))
      if (hit.buildup && gauge && buildsUp) {
        const bar = sparkles
          ? (inSweetScare && match?.bar) || gauge
          : barOf(owner, gauge)
        const state = fill(
          bar,
          gauge,
          atMs,
          hit.buildup * buildupUnit,
          sparkles || tinted ? undefined : owner,
          hit.strength
        )
        const built = burst(bar, gauge, state, event, onField)
        if (built) events.push(...inflict(bar, gauge, built, owner, atMs))
      }
      // A hit inflicts its own Anomaly before a kit reacts to it. The Polarity
      // Disorders at 0:46 and 1:28 of this fight have all of its time left.
      // https://assets.analytics.moe/runs/run_1794054425641
      events.push(...react(event))
      return events
    },
    /** A Stun that the hits don't cause */
    stun,
    /** The part of the Daze that a Stun takes */
    daze: () => daze / maxDaze,
    /** What still happens after the last hit */
    end: () => [
      ...settle(Number.POSITIVE_INFINITY),
      ...(embermark?.release(Number.POSITIVE_INFINITY) ?? []),
      ...endMatch(Number.POSITIVE_INFINITY),
    ],
  }
}

/**
 * Velina's Wind Abloom doesn't count. In five recorded fights with her, Promeia
 * only gained Corrosive Chill for her own.
 */
const isAbloom = (event: ScheduledEvent) =>
  event.type === 'hit' &&
  event.formula.name.endsWith('AbloomDmg') &&
  event.formula.name !== 'windAbloomDmg'

/** Everything that the hits of a replay cause */
export function enemyEvents(
  ledger: readonly (Pick<CombatRecord, 'event' | 'hit'> &
    Partial<Pick<CombatRecord, 'active'>>)[],
  enemy: Enemy,
  counted?: ReadonlySet<string>,
  squad?: SquadAnomalies
): ScheduledEvent[] {
  const tracker = trackEnemy(enemy, counted, squad)
  const events = ledger.flatMap(({ event, hit, active }) => {
    if (event.type === 'stun' && enemy.daze === Number.POSITIVE_INFINITY)
      return tracker.stun(event.atMs, event.durationMs)
    return event.type === 'hit' && hit ? tracker.hit(event, hit, active) : []
  })
  return [...events, ...tracker.end()]
}

/**
 * How close the enemy is to a Stun, from 0 to 1, whenever that changes. It starts
 * at 0. Empty if the hits don't cause the Stuns.
 */
export function dazeLevels(
  ledger: Parameters<typeof enemyEvents>[0],
  enemy: Enemy,
  squad?: SquadAnomalies
) {
  const levels: { atMs: number; value: number }[] = []
  if (enemy.daze === Number.POSITIVE_INFINITY) return levels
  const tracker = trackEnemy(enemy, undefined, squad)
  let last = 0
  for (const { event, hit, active } of ledger) {
    if (event.type !== 'hit' || !hit) continue
    const { atMs } = event
    const stun = tracker.hit(event, hit, active).find((e) => e.type === 'stun')
    if (stun) levels.push({ atMs, value: 1 })
    const value = tracker.daze()
    if (value !== last || stun)
      levels.push({ atMs: stun ? atMs + 1 : atMs, value })
    last = value
  }
  return levels
}

/** The resources of a rotation that events can add to */
export const countedResources = (resources: readonly CombatResource[] = []) =>
  new Set(resources.map(({ owner, key }) => `${owner}:${key}`))
