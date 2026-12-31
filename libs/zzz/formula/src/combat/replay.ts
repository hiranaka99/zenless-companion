import type { AttributeKey, CharacterKey } from '@zenless-companion/zzz/consts'
import type { DamageType, Sheet } from '../data/util'
import type { FormulaRef } from '../persistence'

/** One balance per member and resource. Amounts are trial inputs. */
export type CombatResource = {
  owner: CharacterKey
  key: string
  initial: number
  cap: number
  /**
   * Recovery, on and off field. `enerRegen` reads the owner's Energy Regen from
   * their build in each combat state, so gear can change what they can afford.
   */
  perSecond?: number | 'enerRegen'
}

export type CombatEffect = {
  actor: CharacterKey
  /** The W-Engine or Drive Disc set of the actor. Omit it for their own kit */
  sheet?: Sheet
  condition: string
  value: number
  durationMs: number
  /** The only member who has it, if not everyone whom the condition affects */
  onlyFor?: CharacterKey
}

/**
 * The part of an Agent's stats that an Anomaly keeps from its buildup: ATK and
 * the multipliers for Proficiency, DMG Bonus and DEF
 */
export type AnomalyStrength = readonly number[]

/** One setting of a member's kit, or of the Anomaly on the enemy */
export type CombatSetting = Pick<
  CombatEffect,
  'actor' | 'sheet' | 'condition' | 'value'
>

/** The parts of the row's damage, Daze and Anomaly Buildup that a hit deals */
export const sharesOf = ({
  share = 1,
  dazeShare = share,
  buildupShare = share,
}: Pick<CombatHit, 'share' | 'dazeShare' | 'buildupShare'>) => ({
  share,
  dazeShare,
  buildupShare,
})

export type CombatHit = {
  type: 'hit'
  owner: CharacterKey
  /** The member whose action caused this row, if known. */
  trigger?: CharacterKey
  /**
   * Whose damage it is, if not the owner's. Abloom, for example, uses the stats
   * of whoever built the Anomaly up, but counts for the Agent who triggers it.
   */
  creditTo?: CharacterKey
  formula: FormulaRef
  /**
   * The part of the row that lands now, above 0 and up to 1. A row can stand for
   * several impacts, which may fall on both sides of a buff's end.
   */
  share?: number
  /**
   * The parts of the row's Daze and Anomaly Buildup, if they differ from
   * `share`. They do in rows that add several skills up.
   */
  dazeShare?: number
  buildupShare?: number
  /**
   * The owner attacks by themselves, for example with a turret. For effects,
   * that counts as using a skill of this kind.
   */
  automatic?: true
  /** It is part of another attack, so it doesn't count as using a skill. */
  notCast?: true
  /** A heavy attack, for effects that react to those */
  heavy?: true
  /**
   * For damage of an Anomaly: who built it up, and the strength that it has kept
   * since then
   */
  built?: { by: CharacterKey; strength: AnomalyStrength }
  /** For Disorder: how long the Anomaly that it settles had lasted */
  elapsedMs?: number
  /**
   * Damage that earlier hits have stored, like Embermark. It replaces the result
   * of the formula, which only names it
   */
  stored?: number
  /**
   * What applies to this hit alone, such as who built the Anomaly up. These
   * settings are off for every other hit.
   */
  settings?: readonly CombatSetting[]
}

export type CombatEvent = { atMs: number } & (
  | { type: 'swap'; to: CharacterKey }
  | {
      type: 'action'
      actor: CharacterKey
      key: string
      /** What kind of skill it is, for effects that react to it */
      kind?: DamageType
      costs?: Readonly<Record<string, number>>
      cooldownMs?: number
    }
  | {
      type: 'gain'
      owner: CharacterKey
      key: string
      amount: number
      /** The part of it that each teammate with this resource gets as well */
      teammates?: number
    }
  | { type: 'stun'; durationMs: number }
  /**
   * The enemy starts to suffer an Attribute Anomaly. Only `timeEffects` reads
   * it. Its damage still comes from hits.
   */
  | {
      type: 'anomaly'
      /** The member who caused it */
      actor: CharacterKey
      attribute: AttributeKey
      durationMs: number
    }
  | ({ type: 'effect' } & CombatEffect)
  | CombatHit
)

export type CombatTrial = {
  durationMs: number
  active: CharacterKey
  resources?: readonly CombatResource[]
  events: readonly CombatEvent[]
}

export type CombatState = {
  active: CharacterKey
  stunned: boolean
  effects: readonly (CombatEffect & { endsAtMs: number })[]
}

export type HitResult = {
  damage: number
  daze?: number
  buildup?: number
  attribute?: string
  /** Of the owner, if the hit builds an Anomaly up */
  strength?: AnomalyStrength
}

export type CombatModel = {
  validateEffect: (effect: CombatEffect) => void
  /** The whole row. The replay applies `share`. */
  evaluate: (hit: CombatHit, state: CombatState) => HitResult
  /** Energy Regen per second. Required by resources that recover with it */
  enerRegen?: (owner: CharacterKey, state: CombatState) => number
}

type Balance = CombatResource & {
  current: number
  generated: number
  spent: number
  wasted: number
}

export type CombatRecord = CombatState & {
  event: CombatEvent
  hit?: HitResult
  balances: Balance[]
}

export type Contribution = {
  owner: CharacterKey
  formula: FormulaRef
  attribute?: string
  /** Whole rows landed. Partial hits add their share */
  count: number
  damage: number
}

export type CombatResult = CombatState & {
  /** All totals are conditional on the supplied history, including Stun. */
  breakdown: Contribution[]
  uptime: {
    actor: CharacterKey
    sheet: Sheet
    condition: string
    activeMs: number
  }[]
  elapsedMs: number
  ledger: CombatRecord[]
  agents: { owner: CharacterKey; damage: number; fieldMs: number }[]
  damage: number
  stunnedMs: number
  balances: Balance[]
} & (
    | { status: 'complete'; dps: number; failure?: never }
    | {
        status: 'partial'
        dps?: never
        failure: { index: number; event: CombatEvent; reason: string }
      }
  )

function check(valid: boolean, message: string): asserts valid {
  if (!valid) throw new Error(message)
}

function time(ms: number, allowZero = false) {
  check(
    Number.isSafeInteger(ms) && ms >= (allowZero ? 0 : 1),
    'Invalid combat time in milliseconds'
  )
}

function amount(value: number, allowZero = false) {
  check(
    Number.isFinite(value) && (allowZero ? value >= 0 : value > 0),
    'Invalid resource amount'
  )
}

function id(owner: CharacterKey, key: string) {
  check(!!key.trim(), 'Missing combat key')
  return `${owner}:${key}`
}

/** Float noise from adding the same hits in another order isn't a difference. */
export const same = (a: number, b: number) =>
  Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b))

/** Groups rows that differ only in time. Overlays can split one catalog row. */
export const contributionKey = (
  owner: CharacterKey,
  formula: FormulaRef,
  attribute?: string
) =>
  JSON.stringify([
    owner,
    formula.sheet,
    formula.name,
    formula.dim,
    formula.attribute,
    formula.damageType1,
    formula.damageType2,
    attribute,
  ])

/**
 * Resolve an explicit history. Invalid trial setup throws. An unsupported or
 * impossible event stops at its timestamp and preserves the successful prefix.
 */
export function replayCombat(
  members: readonly CharacterKey[],
  trial: CombatTrial,
  model: CombatModel
): CombatResult {
  const { durationMs, events } = trial
  time(durationMs)
  check(
    members.length >= 1 &&
      members.length <= 3 &&
      new Set(members).size === members.length,
    'Expected one to three distinct squad members'
  )
  function member(key: CharacterKey) {
    check(members.includes(key), `Not in this squad: ${key}`)
  }
  let active = trial.active
  member(active)
  const balances = new Map<string, Balance>()
  for (const resource of trial.resources ?? []) {
    const { owner, key, initial, cap, perSecond = 0 } = resource
    member(owner)
    amount(cap)
    amount(initial, true)
    if (perSecond === 'enerRegen')
      check(!!model.enerRegen, 'This replay cannot read Energy Regen')
    else {
      amount(perSecond, true)
      amount(perSecond * (durationMs / 1000), true)
    }
    check(initial <= cap, 'Initial balance exceeds cap')
    const name = id(owner, key)
    check(!balances.has(name), `Duplicate resource: ${name}`)
    balances.set(name, {
      ...resource,
      current: initial,
      generated: 0,
      spent: 0,
      wasted: 0,
    })
  }
  function balance(owner: CharacterKey, key: string) {
    const name = id(owner, key)
    const b = balances.get(name)
    if (!b) throw new Error(`Undefined resource: ${name}`)
    return b
  }
  function grant(b: Balance, value: number) {
    check(Number.isFinite(b.generated + value), 'Resource overflow')
    const accepted = Math.min(b.cap - b.current, value)
    b.generated += value
    b.wasted += value - accepted
    b.current = Math.min(b.cap, b.current + value)
  }
  const snapshot = () => Array.from(balances.values(), (b) => ({ ...b }))
  const cooldowns = new Map<string, number>()
  const effects = new Map<string, CombatState['effects'][number]>()
  const nameOf = ({ actor, sheet = actor, condition }: CombatEffect) =>
    id(actor, `${sheet}:${condition}`)
  const ledger: CombatRecord[] = []
  const breakdown = new Map<string, Contribution>()
  const uptime = new Map<string, CombatResult['uptime'][number]>()
  function credit(
    { owner: source, creditTo: owner = source, formula, share = 1 }: CombatHit,
    { damage, attribute }: HitResult
  ) {
    const key = contributionKey(owner, formula, attribute)
    const row = breakdown.get(key) ?? {
      owner,
      formula,
      attribute,
      count: 0,
      damage: 0,
    }
    row.count += share
    row.damage += damage
    breakdown.set(key, row)
  }
  const agents = members.map((owner) => ({ owner, damage: 0, fieldMs: 0 }))
  const agent = (owner: CharacterKey) => agents.find((a) => a.owner === owner)!
  let now = 0
  let stunnedUntil = 0
  let stunnedMs = 0
  let damage = 0
  function advance(at: number) {
    time(at, true)
    check(
      at >= now && at <= durationMs,
      'Events must be chronological and within the trial'
    )
    // Stop at each expiry, since a state can change the recovery rates.
    while (now < at) {
      const ends = Array.from(effects.values(), (e) => e.endsAtMs)
      if (now < stunnedUntil) ends.push(stunnedUntil)
      pass(Math.min(at, ...ends))
    }
  }
  /** Spend time in one unchanged state. */
  function pass(at: number) {
    const elapsed = at - now
    for (const b of balances.values()) {
      const rate =
        b.perSecond === 'enerRegen'
          ? model.enerRegen!(b.owner, state())
          : (b.perSecond ?? 0)
      amount(rate, true)
      if (rate) grant(b, rate * (elapsed / 1000))
    }
    agent(active).fieldMs += elapsed
    if (now < stunnedUntil) stunnedMs += elapsed
    // Several members can have an effect of their own at once.
    for (const name of new Set(Array.from(effects.values(), nameOf)))
      uptime.get(name)!.activeMs += elapsed
    for (const [key, effect] of effects) {
      if (effect.endsAtMs > at) continue
      effects.delete(key)
      known = undefined
    }
    now = at
  }
  function until(ms: number) {
    time(ms)
    time(now + ms)
    return now + ms
  }
  // Most events change nothing here. Models can cache by this object.
  let known: CombatState | undefined
  const state = (): CombatState => {
    const stunned = now < stunnedUntil
    if (known?.active !== active || known.stunned !== stunned) known = undefined
    known ??= { active, stunned, effects: [...effects.values()] }
    return known
  }

  function resolve(event: CombatEvent): HitResult | undefined {
    switch (event.type) {
      case 'swap':
        member(event.to)
        check(event.to !== active, 'Member already active')
        active = event.to
        break
      case 'action': {
        const { actor, key, cooldownMs = 0 } = event
        check(actor === active, 'Only the active member can start an action')
        const name = id(actor, key)
        check((cooldowns.get(name) ?? 0) <= now, `Action on cooldown: ${name}`)
        const readyAt = cooldownMs === 0 ? now : until(cooldownMs)
        // Check every cost before spending any of them.
        const costs = Object.entries(event.costs ?? {}).map(([key, cost]) => {
          amount(cost)
          const b = balance(actor, key)
          // Allow only floating point noise from fractional passive recovery.
          check(
            cost - b.current <= 1e-12 * cost,
            `Insufficient ${key} for ${name}`
          )
          return { b, cost }
        })
        for (const { b, cost } of costs) {
          b.current = Math.max(0, b.current - cost)
          b.spent += cost
        }
        cooldowns.set(name, readyAt)
        break
      }
      case 'gain':
        amount(event.amount)
        grant(balance(event.owner, event.key), event.amount)
        if (event.teammates)
          for (const b of balances.values())
            if (b.key === event.key && b.owner !== event.owner)
              grant(b, event.amount * event.teammates)
        break
      case 'stun':
        stunnedUntil = until(event.durationMs)
        break
      case 'anomaly':
        member(event.actor)
        until(event.durationMs)
        break
      case 'effect': {
        member(event.actor)
        model.validateEffect(event)
        const { actor, sheet = actor, condition } = event
        const name = nameOf(event)
        effects.set(`${name}:${event.onlyFor ?? ''}`, {
          ...event,
          endsAtMs: until(event.durationMs),
        })
        known = undefined
        if (!uptime.has(name))
          uptime.set(name, {
            actor,
            sheet,
            condition,
            activeMs: 0,
          })
        break
      }
      case 'hit': {
        member(event.owner)
        if (event.trigger !== undefined) member(event.trigger)
        if (event.creditTo !== undefined) member(event.creditTo)
        const { share, dazeShare, buildupShare } = sharesOf(event)
        check(share > 0 && share <= 1, 'Invalid share of a hit')
        const row = model.evaluate(event, state())
        const hit: HitResult =
          share === 1 && dazeShare === 1 && buildupShare === 1
            ? row
            : {
                ...row,
                damage: row.damage * share,
                ...(row.daze !== undefined && { daze: row.daze * dazeShare }),
                ...(row.buildup !== undefined && {
                  buildup: row.buildup * buildupShare,
                }),
              }
        for (const value of [hit.damage, hit.daze ?? 0, hit.buildup ?? 0])
          check(Number.isFinite(value) && value >= 0, 'Invalid hit result')
        check(Number.isFinite(damage + hit.damage), 'Invalid total damage')
        credit(event, hit)
        damage += hit.damage
        agent(event.creditTo ?? event.owner).damage += hit.damage
        return hit
      }
      default:
        throw new Error('Unsupported combat event')
    }
    return undefined
  }

  function result() {
    return {
      ledger,
      elapsedMs: now,
      breakdown: [...breakdown.values()],
      uptime: [...uptime.values()],
      agents,
      damage,
      stunnedMs,
      balances: snapshot(),
      ...state(),
    }
  }
  for (const [index, event] of events.entries()) {
    try {
      advance(event.atMs)
      // The next window owns hits exactly on this boundary.
      if (now === durationMs) continue
      const hit = resolve(event)
      ledger.push({ event, ...state(), balances: snapshot(), hit })
    } catch (error) {
      return {
        ...result(),
        status: 'partial',
        failure: {
          index,
          event,
          reason: error instanceof Error ? error.message : String(error),
        },
      }
    }
  }
  advance(durationMs)
  return {
    ...result(),
    status: 'complete',
    dps: damage / (durationMs / 1000),
  }
}
