import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { DamageType } from '../data/util'
import type { FormulaRef } from '../persistence'
import { isResourceKey } from './agentActions'
import {
  countedResources,
  type Enemy,
  isAnomalyHit,
  type SquadAnomalies,
  trackEnemy,
} from './enemy'
import type { KitOpening, KitState } from './kitResources'
import { type HitResult, sharesOf } from './replay'
import {
  type Chance,
  countUses,
  goesOnWith,
  happens,
  placeInRow,
  type Rotation,
  type RotationAction,
  type RotationStep,
  type ScheduledEvent,
  type Timing,
} from './rotation'

/** The walker's spare share of every estimated resource cost */
export const defaultReserve = 0.02

/** Something to do with one Agent before the next switch */
export type PlannedVisit = {
  key: CharacterKey
  /** Names in the rotation's `actions` */
  actions: readonly string[]
  /** Time from the start of each action to the next one */
  afterMs: readonly number[]
}

/**
 * What to do, in order and from the start again after the last one. Whatever
 * isn't possible at the time is left out.
 */
export type Plan = {
  normal: readonly PlannedVisit[]
  /** From the start for every Stun */
  stunned: readonly PlannedVisit[]
  /**
   * Outside of Stuns, before anything else as soon as it is possible. This is for
   * visits that have to wait for something, see `waitsFor`
   */
  first?: readonly PlannedVisit[]
  /** Actions to save for a Stun */
  saved?: readonly string[]
}

/** What a hit does on average, by Agent and row */
export type HitTable = {
  get: (
    owner: CharacterKey,
    formula: FormulaRef,
    stunned: boolean
  ) => HitResult | undefined
}

export type WalkRules = {
  /** Everything but the steps */
  base: Omit<Rotation, 'steps' | 'events'> & { durationMs: number }
  enemy: Enemy
  /** Most uses of an action in any minute, if nothing that it costs limits it */
  perMinute: Readonly<Record<string, number>>
  /** Time before an action that starts a visit, in milliseconds */
  leads?: Readonly<Record<string, number>>
  /** Chain Attacks that need no switch */
  inPlace?: ReadonlySet<string>
  openings?: Partial<Record<CharacterKey, readonly KitOpening[]>>
  hits: HitTable
  /** What actions take to start without spending it, by action */
  needs?: Readonly<Record<string, Readonly<Record<string, number>>>>
  /** Actions that only exist for a while after another one, by action */
  during?: Readonly<Record<string, KitState>>
  /** What the builds do to Anomalies. Without it, nothing reacts with them */
  anomalies?: SquadAnomalies
  /** Energy per second, by Agent */
  regen: Partial<Record<CharacterKey, number>>
  /** Resources to have left after paying, as a part of the cost */
  reserve?: number
  /** Known Stuns, instead of working them out from `hits` */
  stuns?: readonly { from: number; to: number }[]
  /** An exact replay. What it gave counts for as long as the walk repeats it */
  replayed?: Replayed
}

export type Replayed = {
  steps: readonly RotationStep[]
  /** What the hits of the replay caused */
  caused: readonly ScheduledEvent[]
  /** When the replay stopped */
  untilMs: number
}

export type WalkedVisit = {
  key: CharacterKey
  actions: string[]
  atMs: number
  stunned: boolean
}

export type Walk = {
  active: CharacterKey
  steps: RotationStep[]
  visits: WalkedVisit[]
  /** Stuns, Anomalies and Disorders that the hits should cause */
  caused: ScheduledEvent[]
  /** A quick estimate for the whole squad */
  damage: number
}

const mid = (timing: Timing) =>
  typeof timing === 'number' ? timing : timing.ms

const parries: ReadonlySet<DamageType | undefined> = new Set<DamageType>([
  'defensiveAssist',
  'evasiveAssist',
  'counterAssist',
])
/** These answer an attack of the enemy. */
const answers: ReadonlySet<DamageType | undefined> = new Set<
  DamageType | undefined
>([...parries, 'dodgeCounter'])
/** Whether the action needs an attack of the enemy, or has a cost */
export const waitsFor = ({
  kind,
  costs = {},
}: Pick<RotationAction, 'kind' | 'costs'>) =>
  answers.has(kind) || Object.keys(costs).length > 0

/** These only happen while switching in. */
const entries: ReadonlySet<DamageType | undefined> = new Set<DamageType>([
  'chain',
  'quickAssist',
  'defensiveAssist',
  'evasiveAssist',
])
const waitMs = 250

/** Something that happens at a time */
type Upcoming = { atMs: number; event: ScheduledEvent }
type Prepared = {
  after: number
  whileActing?: true
  chance?: Chance
  event: ScheduledEvent
}[]

/** The events of every action with plain times, since walks repeat them a lot */
const prepared = new WeakMap<WalkRules['base'], Map<string, Prepared>>()
function eventsOf(base: WalkRules['base'], id: string) {
  const known = prepared.get(base) ?? new Map<string, Prepared>()
  prepared.set(base, known)
  const events =
    known.get(id) ??
    base.actions[id].events.map(({ whileActing, chance, ...event }) => ({
      after: mid(event.atMs),
      whileActing,
      chance,
      event,
    }))
  known.set(id, events)
  return events
}

type BackgroundHit = {
  atMs: number
  stunned?: boolean
  event: ScheduledEvent
}

/** Everything that happens in the background, in order */
const backgrounds = new WeakMap<WalkRules['base'], BackgroundHit[]>()
function backgroundOf(base: WalkRules['base']) {
  const known = backgrounds.get(base)
  if (known) return known
  const list: BackgroundHit[] = []
  for (const { everyMs, stunned, event } of base.background ?? [])
    for (let atMs = everyMs; atMs < base.durationMs; atMs += everyMs)
      list.push({ atMs, stunned, event: event as ScheduledEvent })
  list.sort((a, b) => a.atMs - b.atMs)
  backgrounds.set(base, list)
  return list
}

/**
 * Turn a plan into steps that the squad can afford and that the enemy allows.
 * It only estimates Daze and Energy, which is much faster than a replay.
 */
export function walkPlan(
  plan: Plan,
  {
    base,
    enemy,
    perMinute,
    leads = {},
    inPlace,
    openings = {},
    needs = {},
    during = {},
    hits,
    anomalies,
    regen,
    reserve = defaultReserve,
    stuns,
    replayed,
  }: WalkRules
): Walk {
  const { durationMs, actions, resources = [] } = base
  const steps: RotationStep[] = []
  const visits: WalkedVisit[] = []
  let active = (plan.normal[0] ?? plan.stunned[0])?.key
  if (!active) throw new Error('The plan is empty')
  const first = active

  const balances = new Map(
    resources.map(({ owner, key, initial, cap, perSecond = 0 }) => [
      `${owner}:${key}`,
      {
        owner,
        key,
        amount: initial,
        /** What didn't fit since it last paid for something */
        over: initial < cap ? 0 : Number.POSITIVE_INFINITY,
        // Kits give theirs in whole parts, at known times.
        isEstimate: isResourceKey(key) || !!perSecond,
        cap,
        perMs: (perSecond === 'enerRegen' ? regen[owner]! : perSecond) / 1000,
      },
    ])
  )
  const background = backgroundOf(base)
  let nextBackground = 0
  /** What still has to happen, soonest last */
  const pending: Upcoming[] = []
  /** Up to when the gains of the exact replay count, and how far it matches */
  let exactUntil = replayed ? replayed.untilMs : Number.NEGATIVE_INFINITY
  let compared = 0
  const tracker = trackEnemy(enemy, countedResources(resources), anomalies)
  const caused: ScheduledEvent[] = []
  let now = 0
  let damage = 0
  const windows: { from: number; to: number }[] = []
  let stun = { from: -1, to: -1, chains: 0 }
  /** Its length changes while it lasts. */
  let stunEvent: { durationMs: number } | undefined
  /** What the kit of the active member opened for the next one */
  let open: { by: KitOpening; step: number } | undefined

  function place(atMs: number, event: ScheduledEvent) {
    let at = pending.length
    while (at && pending[at - 1].atMs <= atMs) at--
    pending.splice(at, 0, { atMs, event })
  }
  for (const event of replayed?.caused ?? [])
    if (event.type === 'gain' && mid(event.atMs) <= exactUntil)
      place(mid(event.atMs), event)
  /**
   * Once a step differs, the replay no longer tells what comes after it. The
   * last step can still get another length or cost.
   */
  function compareSteps() {
    if (!replayed || now >= exactUntil) return
    const same = (at: number) => {
      const [mine, other] = [steps[at], replayed.steps[at]]
      if (at === steps.length - 1 && 'action' in mine)
        return other && 'action' in other && other.action === mine.action
      return JSON.stringify(mine) === JSON.stringify(other)
    }
    while (compared < steps.length && same(compared)) compared++
    if (compared < steps.length) {
      exactUntil = now
      const known = new Set(replayed.caused)
      for (let i = pending.length - 1; i >= 0; i--)
        if (known.has(pending[i].event)) pending.splice(i, 1)
    }
    // Look at the last one again, now that it can't change.
    else compared = steps.length - 1
  }
  type Balance = NonNullable<ReturnType<typeof balances.get>>
  function add(balance: Balance, amount: number) {
    const total = balance.amount + amount
    balance.amount = Math.min(balance.cap, total)
    balance.over += total - balance.amount
  }
  function pay(balance: Balance | undefined, amount: number) {
    if (!balance) return
    balance.amount = Math.max(0, balance.amount - amount)
    balance.over = 0
  }
  /**
   * Whether it covers an amount with the reserve. Costs can be as high as the
   * cap, so what didn't fit counts as well.
   */
  function covers(balance: Balance | undefined, amount: number) {
    if (!balance) return true
    const { cap, over, isEstimate } = balance
    return (
      balance.amount >= Math.min(cap, amount) &&
      balance.amount + over >= amount * (isEstimate ? 1 + reserve : 1)
    )
  }
  function happen(atMs: number, event: ScheduledEvent) {
    if (event.type === 'gain') {
      for (const balance of balances.values()) {
        if (balance.key !== event.key) continue
        const part = balance.owner === event.owner ? 1 : (event.teammates ?? 0)
        add(balance, event.amount * part)
      }
      return
    }
    if (event.type !== 'hit') return
    const { share, dazeShare, buildupShare } = sharesOf(event)
    const row = hits.get(event.owner, event.formula, isStunned(atMs))
    if (!row) return
    // Damage that the hits cause is added up at the end.
    if (!isAnomalyHit(event.formula)) damage += row.damage * share
    const effects = tracker.hit(
      { ...event, atMs },
      {
        damage: row.damage * share,
        daze: (row.daze ?? 0) * dazeShare,
        buildup: (row.buildup ?? 0) * buildupShare,
        attribute: row.attribute,
      },
      active
    )
    for (const effect of effects) {
      if (effect.type === 'stun') {
        // Known Stuns come from an exact replay.
        if (stuns) continue
        const from = mid(effect.atMs)
        stun = { from, to: from + effect.durationMs, chains: 0 }
        stunEvent = effect
        windows.push(stun)
      }
      caused.push(effect)
      // Disorder also deals Daze.
      if (
        effect.type === 'gain' ||
        (effect.type === 'hit' && isAnomalyHit(effect.formula))
      )
        if (effect.type !== 'gain' || mid(effect.atMs) > exactUntil)
          place(mid(effect.atMs), effect)
    }
    if (stunEvent) stun.to = stun.from + stunEvent.durationMs
  }
  const isStunned = (at: number) => stun.from <= at && at < stun.to

  /** Let everything up to `at` happen */
  function advance(at: number) {
    if (at <= now) return
    for (;;) {
      const next = pending.at(-1)
      const other = background[nextBackground]
      if (other && other.atMs < (next?.atMs ?? Number.POSITIVE_INFINITY)) {
        // On a tie, the replay plays the action first.
        if (other.atMs >= at) break
        nextBackground++
        if (
          other.stunned === undefined ||
          other.stunned === isStunned(other.atMs)
        )
          happen(other.atMs, other.event)
        continue
      }
      if (!next || next.atMs > at) break
      pending.pop()
      happen(next.atMs, next.event)
    }
    for (const balance of balances.values())
      add(balance, balance.perMs * (at - now))
    now = at
    const known = stuns?.find((s) => s.from <= at && at < s.to)
    if (known && known.from !== stun.from) stun = { ...known, chains: 0 }
    if (known && known !== windows.at(-1)) windows.push(known)
  }
  const usesOf = countUses()
  let lastUse: ReturnType<typeof usesOf>
  function schedule(id: string, from: number, lengthMs: number, inRow: number) {
    const use = usesOf(id, inRow)
    lastUse = use
    for (const { after, whileActing, chance, event } of eventsOf(base, id))
      if ((!whileActing || after < lengthMs) && happens(chance, ...use))
        place(from + after, event)
  }
  /** Add the hits that the last use of an action only has if it lasts longer */
  function scheduleRest(
    id: string,
    from: number,
    shortMs: number,
    lengthMs: number
  ) {
    for (const { after, whileActing, chance, event } of eventsOf(base, id))
      if (
        whileActing &&
        after >= shortMs &&
        after < lengthMs &&
        happens(chance, ...lastUse)
      )
        place(from + after, event)
  }

  // The same clock as in compileRotation
  let canSwap = 0
  let canAct = 0
  const busyUntil = new Map<CharacterKey, number>()
  const used = new Map<string, number[]>()
  /** When a state last ended early, by the action that starts it */
  const over = new Map<string, number>()
  let nextAttack = 0
  let nextParry = 0

  type Demand = { balance: Balance | undefined; amount: number }
  const demands = new Map<string, Demand[]>()
  /** What an action costs and needs */
  function demandsOf(
    id: string,
    actor: CharacterKey,
    costs: Readonly<Record<string, number>>
  ) {
    const known = demands.get(id)
    if (known) return known
    const list = [costs, needs[id] ?? {}].flatMap((amounts) =>
      Object.entries(amounts).map(([key, amount]) => ({
        balance: balances.get(`${actor}:${key}`),
        amount,
      }))
    )
    demands.set(id, list)
    return list
  }

  /** What the member pays to start this now, or undefined if they can't */
  function priceOf(id: string, at: number, before?: string) {
    const { actor, kind, costs = {} } = actions[id]
    const stunned = isStunned(at)
    if (!stunned && plan.saved?.includes(id)) return undefined
    const enters = !before && actor !== active
    const alone = kind === 'chain' && inPlace?.has(id) && !enters
    if (entries.has(kind) && !enters && !alone) return undefined
    const window = stunned && stun.chains < enemy.chainAttacks
    if (enters && open?.by.gives === 'ult' && kind === 'ult' && window)
      return { costs: {}, opened: true }
    if (kind === 'chain' && !alone && !window) {
      if (open?.by.gives !== 'chain') return undefined
      return { costs, opened: true }
    }
    // A Stunned enemy doesn't attack.
    if (answers.has(kind) && (stunned || at < nextAttack)) return undefined
    if (parries.has(kind) && at < nextParry) return undefined
    if (
      kind === 'assistFollowUp' &&
      (!before || !answers.has(actions[before].kind))
    )
      return undefined
    const state = during[id]
    if (state) {
      const from = used.get(state.after)?.at(-1)
      const ended = over.get(state.after) ?? Number.NEGATIVE_INFINITY
      if (from === undefined || from <= ended || at > from + state.ms)
        return undefined
    }
    const isPaid = kind === 'ult' && Object.keys(costs).length > 0
    if (!isPaid && (kind !== 'chain' || alone)) {
      const most = perMinute[id] ?? Number.POSITIVE_INFINITY
      const times = used.get(id) ?? []
      // The first of the latest uses that together reach the limit
      if (times.length >= most && !(times[times.length - most] <= at - 60000))
        return undefined
    }
    for (const { balance, amount } of demandsOf(id, actor, costs))
      if (!covers(balance, amount)) return undefined
    return { costs }
  }

  /** Take what the last member's kit offered, and let them pay for it */
  function takeOpening({ by, step }: NonNullable<typeof open>) {
    const opener = steps[step]
    if (!('action' in opener)) return
    const { actor, costs } = actions[opener.action]
    pay(balances.get(`${actor}:${by.resource}`), by.costs)
    steps[step] = {
      ...opener,
      costs: { ...(opener.costs ?? costs), [by.resource]: by.costs },
    }
  }
  /** What the member's kit opens with their last action */
  function openingAfter(key: CharacterKey, id: string, at: number) {
    const by = openings[key]?.find(
      ({ actions: names, stunned, resource, needs }) =>
        names.includes(id.slice(key.length + 1)) &&
        (!stunned || isStunned(at)) &&
        balances.has(`${key}:${resource}`) &&
        covers(balances.get(`${key}:${resource}`), needs)
    )
    return by && { by, step: steps.length - 1 }
  }

  function wait(ms: number) {
    steps.push({ waitMs: ms })
    canAct += ms
    canSwap = canAct
  }

  /** When the member can act again, and when another one can switch in */
  function occupy(id: string, from: number, lengthMs: number) {
    const { actor, swapMs } = actions[id]
    canAct = from + lengthMs
    canSwap = Math.min(
      canAct,
      from + (swapMs === undefined ? lengthMs : mid(swapMs))
    )
    busyUntil.set(actor, canAct)
  }

  /**
   * Only the next action cuts one short. If that one isn't played after all, the
   * last action takes its usual time.
   */
  function finishLast() {
    const step = steps.at(-1)
    if (!step || !('action' in step) || step.forMs === undefined) return
    const { action: id, forMs, ...rest } = step
    const shortMs = mid(forMs)
    const lengthMs = mid(actions[id].durationMs)
    if (shortMs >= lengthMs) return
    const from = canAct - shortMs
    steps[steps.length - 1] = { action: id, ...rest }
    scheduleRest(id, from, shortMs, lengthMs)
    occupy(id, from, lengthMs)
  }

  function visit({ key, actions: names, afterMs }: PlannedVisit) {
    const stunnedBefore = isStunned(now)
    const done: string[] = []
    let start = 0
    for (const [i, id] of names.entries()) {
      const swaps = !i && key !== active
      const lead = i ? 0 : (leads[id] ?? 0)
      const at =
        lead + (swaps ? Math.max(canSwap, busyUntil.get(key) ?? 0) : canAct)
      if (at >= durationMs) break
      // Members who are still busy would move the clock ahead. Only do that for
      // something that they can already afford.
      if (!i && at > now && !priceOf(id, at)) break
      advance(at)
      // Turn to the enemy's Stun as soon as it starts.
      if (i && !stunnedBefore && isStunned(at) && plan.stunned.length) break
      const price = priceOf(id, at, names[i - 1])
      if (!price) {
        if (!i && at > canSwap) wait(Math.max(0, at - canAct))
        break
      }
      const { kind } = actions[id]
      if (price.opened && open) takeOpening(open)
      if (swaps) {
        steps.push({ swap: key })
        active = key
      }
      if (lead) steps.push({ waitMs: lead })
      const action = actions[id]
      if (!i) start = at
      const isLast = i === names.length - 1
      const length = isLast ? mid(action.durationMs) : afterMs[i]
      steps.push({
        action: id,
        ...(!isLast && { forMs: length }),
        ...(price.costs !== action.costs && { costs: price.costs }),
      })
      done.push(id)
      compareSteps()
      for (const [resource, cost] of Object.entries(price.costs))
        pay(balances.get(`${key}:${resource}`), cost)
      const state = during[id]
      for (const [resource, least] of Object.entries(state?.least ?? {}))
        if ((balances.get(`${key}:${resource}`)?.amount ?? 0) < least)
          over.set(state.after, at)
      const times = used.get(id)
      if (times) times.push(at)
      else used.set(id, [at])
      // An upgraded Chain Attack still uses up a Chain Attack of the Stun.
      if (swaps && isStunned(at) && (kind === 'chain' || price.opened))
        stun.chains++
      open = openingAfter(key, id, at)
      if (answers.has(action.kind)) nextAttack = at + enemy.attackEveryMs
      if (parries.has(action.kind)) nextParry = at + enemy.parryEveryMs
      schedule(
        id,
        at,
        length,
        placeInRow(goesOnWith(id, names[i - 1]), goesOnWith(id, names[i + 1]))
      )
      occupy(id, at, length)
    }
    if (done.length && done.length < names.length) finishLast()
    if (done.length)
      visits.push({ key, actions: done, atMs: start, stunned: stunnedBefore })
    return done.length > 0
  }

  const next = { normal: 0, stunned: 0 }
  let lastStun = -1
  let lastRecovery = -1
  /** Play the next possible visit of a list */
  function play(name: 'normal' | 'stunned') {
    const list = plan[name]
    for (let tried = 0; tried < list.length; tried++)
      if (visit(list[next[name]++ % list.length])) return true
    return false
  }
  while (canSwap < durationMs) {
    advance(canSwap)
    if (isStunned(now) && stun.from !== lastStun) {
      lastStun = stun.from
      next.stunned = 0
    }
    if (!isStunned(now) && lastStun !== lastRecovery) {
      lastRecovery = lastStun
      // The enemy goes on where the Stun stopped it.
      const after = (atMs: number) => stun.to + Math.max(0, atMs - stun.from)
      nextAttack = after(nextAttack)
      nextParry = after(nextParry)
    }
    if (isStunned(now) && play('stunned')) continue
    if (!isStunned(now) && plan.first?.some(visit)) continue
    if (play('normal')) continue
    wait(waitMs)
  }
  advance(durationMs)
  caused.push(...tracker.end())
  for (const { from, to } of stuns ?? [])
    caused.push({ type: 'stun', atMs: from, durationMs: to - from })
  for (const event of caused) {
    if (event.type !== 'hit') continue
    const at = mid(event.atMs)
    if (at >= durationMs) continue
    const stunned = windows.some((w) => w.from <= at && at < w.to)
    const row = hits.get(event.owner, event.formula, stunned)
    damage += event.stored ?? (row?.damage ?? 0) * (event.share ?? 1)
  }
  return { active: first, steps, visits, caused, damage }
}
