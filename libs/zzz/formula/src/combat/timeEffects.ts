import type { AttributeKey, CharacterKey } from '@zenless-companion/zzz/consts'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import { contaminatedAttributes } from '../data/common/anomaly'
import type { DamageType, Sheet } from '../data/util'
import { lookupFormulaRef } from '../formulaRef'
import { type AttackingBangboo, bangbooTimes } from './bangboo'
import { damageRef, skillOfRow } from './damageRef'
import type {
  EffectRule,
  EffectTime,
  EffectTrigger,
  FollowUp,
  FollowUpHit,
  Gauge,
  HitKind,
  KitState,
  PointChange,
  Points,
  TriggeredRule,
} from './effectRules'
import { cleansing, countsAs, kitStates, summonRows } from './kitRules'
import type { CombatEvent, CombatTrial } from './replay'

export type OwnedRule = {
  actor: CharacterKey
  sheet: Sheet
  condition: string
  mindscape: number
  potential?: number
  rule: EffectRule
}

/** From `from` up to, but not including `to` */
type Window = { from: number; to: number }
/** `after` is the event that started it. Without one, it starts before others */
type Level = Window & {
  value: number
  after?: number
  /** The only member who has it */
  onlyFor?: CharacterKey
}
type Attacker = CharacterKey | 'bangboo' | `${CharacterKey}:summon`
type Start = {
  at: number
  index: number
  /** The attacker or the trigger that stacks count for */
  by: Attacker | EffectTrigger
  /** When it ends */
  to: number
  /** Only changes the time of a running effect */
  running?: 'prolong' | 'refresh' | 'end'
}

const anomalyTypes: ReadonlySet<unknown> = new Set<DamageType>([
  'anomaly',
  'disorder',
  'vortex',
  'abloom',
])

function hitTags({ owner, formula }: CombatEvent & { type: 'hit' }) {
  const tag = lookupFormulaRef(formula)?.tag
  const types: (HitKind | null | undefined)[] = [
    tag?.damageType1,
    tag?.damageType2,
    ...(tag?.skillType1 === 'assistSkill' ? [tag.skillType1] : []),
  ]
  return {
    types,
    anomaly:
      types.some((type) => anomalyTypes.has(type)) ||
      tag?.q === 'anomalyDmg' ||
      tag?.q === 'derivedDmg',
    attribute: tag?.attribute ?? getCharacterMeta(owner).attribute,
  }
}

const contaminates = (attribute: AttributeKey) =>
  contaminatedAttributes.some((a) => a === attribute)

/** Who hits the enemy: the member, or something that they summoned */
const attackerOf = ({
  owner,
  creditTo,
  formula,
}: CombatEvent & { type: 'hit' }) =>
  summonRows[owner]?.includes(skillOfRow(formula.name))
    ? (`${owner}:summon` as const)
    : (creditTo ?? owner)

/**
 * Hits that show another skill than the one that their action began with. An
 * attack can go on as an EX Special Attack, or a parry as an Assist Follow-Up.
 */
function laterCasts(
  events: readonly CombatEvent[],
  origins: readonly (number | undefined)[],
  tags: ReadonlyMap<CombatEvent, ReturnType<typeof hitTags>>
) {
  const casts = new Map<CombatEvent, DamageType>()
  const kinds = new Map<number, Set<unknown>>()
  for (const [index, event] of events.entries()) {
    const origin = origins[index]
    if (origin === undefined) continue
    if (event.type === 'action' && event.kind)
      kinds.set(origin, new Set([event.kind]))
    else if (event.type === 'hit' && !event.automatic) {
      const [type] = tags.get(event)!.types
      const known = kinds.get(origin)
      if (!known || !type || type === 'assistSkill' || known.has(type)) continue
      known.add(type)
      casts.set(event, type)
    }
  }
  return casts
}

/** How long the enemy suffers each Anomaly, until its end or the next one */
export function anomalyWindows(events: readonly CombatEvent[]) {
  const anomalies: (Window & { attribute: AttributeKey })[] = []
  for (const event of events) {
    if (event.type !== 'anomaly') continue
    const { attribute, atMs, durationMs } = event
    // Only another Windswept replaces Windswept. It ends the other Anomalies.
    for (const old of anomalies)
      if (attribute === 'wind' || old.attribute !== 'wind')
        old.to = Math.min(old.to, atMs)
    anomalies.push({ attribute, from: atMs, to: atMs + durationMs })
  }
  return anomalies
}

/** What happened in the trial, apart from the effects */
function history(
  { active: first, events, durationMs }: CombatTrial,
  origins: readonly (number | undefined)[]
) {
  const fields: (Window & { member: CharacterKey })[] = []
  const anomalies = anomalyWindows(events)
  let active = first
  let since = 0
  const stuns: Window[] = []
  const tags = new Map<CombatEvent, ReturnType<typeof hitTags>>()
  /** Hits of the member on the field, without those that start by themselves */
  const fielded = new Set<CombatEvent>()
  for (const event of events) {
    const { atMs } = event
    if (event.type === 'swap') {
      fields.push({ member: active, from: since, to: atMs })
      active = event.to
      since = atMs
    } else if (event.type === 'stun') {
      const last = stuns.at(-1)
      const to = atMs + event.durationMs
      // Another one before the end replaces it.
      if (last && atMs < last.to) last.to = to
      else stuns.push({ from: atMs, to })
    } else if (event.type === 'hit') {
      tags.set(event, hitTags(event))
      if (event.owner === active && !event.automatic) fielded.add(event)
    }
  }
  fields.push({ member: active, from: since, to: durationMs })
  const contaminations = anomalies.flatMap(({ attribute, from, to }) => {
    if (attribute !== 'wind') return []
    const found: (Window & { attribute: AttributeKey; after: number })[] = []
    let current: (typeof found)[number] | undefined
    for (const [after, event] of events.entries()) {
      const { atMs } = event
      if (event.type !== 'hit' || atMs < from || atMs >= to) continue
      const { name } = event.formula
      if (cleansing[event.owner]?.includes(skillOfRow(name))) {
        if (current) current.to = atMs
        current = undefined
        continue
      }
      // Vortex changes the attribute to its own. Otherwise the first hit of
      // another attribute sets it. In 104 of 109 recorded cases that was the first
      // one of the member on the field, no matter what others hit before.
      const isVortex = name.startsWith('vortexDmgInst')
      if (!isVortex && (current || !fielded.has(event))) continue
      const by = tags.get(event)?.attribute
      if (!by || !contaminates(by) || current?.attribute === by) continue
      if (current) current.to = atMs
      current = { from: atMs, to, after, attribute: by }
      found.push(current)
    }
    return found
  })
  const casts = laterCasts(events, origins, tags)
  return { fields, anomalies, casts, contaminations, stuns, tags }
}

const covers = ({ from, to }: Window, at: number) => from <= at && at < to

/** The last event before this time, or -1 */
const before = ({ events }: CombatTrial, at: number) => {
  const next = events.findIndex((event) => event.atMs >= at)
  return next < 0 ? events.length - 1 : next - 1
}

type History = ReturnType<typeof history> & {
  /** When the Bangboo hits */
  bangboo: readonly number[]
  /** Whether another effect of the member applies to this event */
  isOn: (actor: CharacterKey, condition: string, index: number) => boolean
  /** The events that start a state of the member's kit. -1 is the opening */
  startsOf: (actor: CharacterKey, state: KitState) => ReadonlySet<number>
  /** When the member has a state of their kit, or anyone an Ether Veil */
  during: (actor: CharacterKey, state: KitState) => Level[]
}

/** `Skill_0` for the first hit, or `Skill` for all of them */
const isRow = (rows: readonly string[], name: string) =>
  rows.includes(name) || rows.includes(skillOfRow(name))

/** How many stacks the event gives, or 0 */
function stacksFrom(
  trigger: EffectTrigger,
  event: CombatEvent,
  index: number,
  { actor, mindscape }: Pick<OwnedRule, 'actor' | 'mindscape'>,
  past: History
) {
  const { anomalies, casts, fields, stuns, tags, isOn, startsOf } = past
  const { by, during, outside, contaminated, offField, specialty } = trigger
  const { stacks = 1 } = trigger
  if (mindscape < (trigger.mindscape ?? 0)) return 0
  const counts = (member: CharacterKey) =>
    (by === 'squad' || (member === actor) !== (by === 'others')) &&
    (!specialty || specialty.includes(getCharacterMeta(member).specialty))
  let given = false
  if ('starts' in trigger) given = startsOf(actor, trigger.starts).has(index)
  else if ('stun' in trigger) given = event.type === 'stun'
  else if ('enter' in trigger) given = event.type === 'swap' && counts(event.to)
  else if ('leave' in trigger)
    given =
      event.type === 'swap' &&
      fields.some((f) => f.to === event.atMs && counts(f.member))
  else if ('anomaly' in trigger)
    given =
      event.type === 'anomaly' &&
      counts(event.actor) &&
      (trigger.anomaly === 'any' || trigger.anomaly === event.attribute)
  else if (event.type === 'action' && counts(event.actor)) {
    if ('cast' in trigger)
      given = !!event.kind && trigger.cast.includes(event.kind)
    else if ('energy' in trigger) {
      const full = Math.floor((event.costs?.['energy'] ?? 0) / trigger.energy)
      if (!full || !fits()) return 0
      return trigger.each ? stacks * full : full && stacks
    }
  } else if (event.type === 'hit' && counts(event.creditTo ?? event.owner)) {
    if ('cast' in trigger) {
      const also =
        casts.get(event) ?? countsAs[event.owner]?.[event.formula.name]
      given = trigger.cast.some(
        (type) =>
          type === also ||
          (event.automatic &&
            !event.notCast &&
            tags.get(event)!.types.includes(type))
      )
    } else if ('row' in trigger)
      given =
        // Other members have rows of the same effect under their own name.
        (!!by || event.formula.sheet === actor) &&
        isRow(trigger.row, event.formula.name) &&
        (!trigger.heavy || !!event.heavy)
    else if ('hit' in trigger) {
      const { hit, attribute, heavy } = trigger
      const tag = tags.get(event)!
      const wanted =
        attribute === 'own' ? getCharacterMeta(actor).attribute : attribute
      given =
        (hit === 'any'
          ? !tag.anomaly
          : hit.some((type) => tag.types.includes(type))) &&
        (!wanted || tag.attribute === wanted) &&
        (!heavy || !!event.heavy)
    }
  }
  return given && fits() ? stacks : 0

  function fits() {
    const { atMs } = event
    const suffers = (which: AttributeKey | 'any') =>
      anomalies.some(
        (a) => covers(a, atMs) && (which === 'any' || a.attribute === which)
      )
    if (
      during === 'stun'
        ? !stuns.some((s) => covers(s, atMs))
        : during && !suffers(during)
    )
      return false
    if (outside && suffers(outside)) return false
    if (
      contaminated &&
      !past.contaminations.some(
        (c) => c.attribute === contaminated && covers(c, atMs)
      )
    )
      return false
    const isActive = (member: CharacterKey) =>
      fields.some((f) => f.member === member && covers(f, atMs))
    if (offField && isActive(actor)) return false
    if (trigger.byActive && !(event.type === 'hit' && isActive(event.owner)))
      return false
    return !trigger.with || isOn(actor, trigger.with, index)
  }
}

/** Add up overlapping stacks */
function levels(stacks: readonly (Window & { after?: number })[]): Level[] {
  const changes = new Map<number, { by: number; after?: number }>()
  const at = (time: number) => {
    const change = changes.get(time) ?? { by: 0 }
    changes.set(time, change)
    return change
  }
  for (const { from, to, after } of stacks) {
    const start = at(from)
    start.by++
    start.after = after
    at(to).by--
  }
  const edges = [...changes].sort(([a], [b]) => a - b)
  const result: Level[] = []
  let value = 0
  for (const [i, [from, { by, after }]] of edges.entries()) {
    value += by
    const last = result.at(-1)
    // A stack that replaces another one changes nothing.
    if (value && last?.value === value && last.to === from)
      last.to = edges[i + 1][0]
    else if (value) result.push({ from, to: edges[i + 1][0], value, after })
  }
  return result
}

function stackLevels(
  rule: TriggeredRule,
  starts: readonly Start[],
  max: number,
  end: number
): Level[] {
  const { timers = 'shared', extend, fullMs, growEveryMs, prolong } = rule
  if (timers === 'separate' || timers === 'member' || timers === 'trigger') {
    const stacks: (Window & { after: number; by: Start['by'] })[] = []
    for (const { at, index, by, to } of starts) {
      const live = stacks.filter((s) => covers(s, at))
      // A new stack replaces the oldest one, or the one of the same cause.
      const old =
        (timers !== 'separate' && live.find((s) => s.by === by)) ||
        (live.length >= max ? live[0] : undefined)
      if (old) old.to = at
      stacks.push({ from: at, to, after: index, by })
    }
    return levels(stacks.filter((s) => s.from < s.to))
  }

  const result: Level[] = []
  const full: Level[] = []
  let prolonged = 0
  for (const { at, index, running, ...start } of starts) {
    // Only a decaying effect has levels ahead.
    let last = result.length - 1
    while (last >= 0 && result[last].from > at) last--
    const latest = result[last] as Level | undefined
    const live = latest && at < latest.to ? latest : undefined
    if (running) {
      if (!live) continue
      if (running === 'end') live.to = Math.min(live.to, start.to)
      else if (running === 'refresh') live.to = Math.max(live.to, start.to)
      else if (prolonged++ < (prolong!.times ?? Number.POSITIVE_INFINITY))
        live.to += prolong!.ms
      continue
    }
    prolonged = 0
    result.length = last + 1
    let { to } = start
    const ms = to - at
    if (live && extend)
      to =
        'capMs' in extend
          ? Math.min(live.to + ms, at + extend.capMs)
          : live.to + (live.to - at < extend.belowMs ? extend.ms : 0)
    const value = live && !growEveryMs ? Math.min(max, live.value + 1) : 1
    if (fullMs && value === max) {
      const open = full.at(-1)
      if (open && at <= open.to) open.to = at + fullMs
      else full.push({ from: at, to: at + fullMs, value: 1, after: index })
    }
    if (live?.value === value) live.to = Math.max(live.to, to)
    else {
      if (live) live.to = at
      result.push({ from: at, to, value, after: index })
    }
    if (timers !== 'decay') continue
    let from = to
    for (let next = value - 1; next > 0; next--) {
      result.push({ from, to: from + ms, value: next })
      from += ms
    }
  }
  if (fullMs) return full
  if (!growEveryMs) return result
  return result.flatMap(({ from, to }) => {
    const until = Math.min(to, end)
    const grown: Level[] = []
    for (let value = 1; value <= max; value++) {
      const at = from + value * growEveryMs
      if (at >= until) break
      const next = value === max ? until : Math.min(until, at + growEveryMs)
      grown.push({ from: at, to: next, value })
    }
    return grown
  })
}

/**
 * Follow the points of a gauge from one event to the next.
 * @returns whether it's full after an event, and with `use` empties it
 */
function fillGauge(
  { full, gains }: Gauge,
  owned: OwnedRule,
  { events }: CombatTrial,
  origins: readonly (number | undefined)[],
  past: History
) {
  const sources = gains.map((gain) => ({
    ...gain,
    ready: 0,
    counted: new Set<number>(),
  }))
  let points = full
  return (index: number, use?: true) => {
    if (use) {
      points = 0
      return true
    }
    const { atMs } = events[index]
    const origin = origins[index]
    for (const source of sources) {
      const { on, everyMs, counted } = source
      if (
        atMs < source.ready ||
        !stacksFrom(on, events[index], index, owned, past)
      )
        continue
      if (everyMs) source.ready = atMs + everyMs
      else if (origin !== undefined) {
        if (counted.has(origin)) continue
        counted.add(origin)
      }
      points = Math.min(full, points + source.points)
    }
    return points >= full
  }
}

/** Follow the points of a follow-up from one event to the next */
function countPoints(
  { initial, atStart, max, gains, ms, empties = [], reserve }: Points,
  owned: Pick<OwnedRule, 'actor' | 'mindscape'>,
  { events }: CombatTrial,
  origins: readonly (number | undefined)[],
  past: History
) {
  const { mindscape } = owned
  let left =
    atStart && mindscape >= atStart.mindscape ? atStart.initial : initial
  let stored = reserve?.initial ?? 0
  let spent = 0
  let lostAt = Number.POSITIVE_INFINITY
  const store = (points: number) => {
    stored = Math.min(reserve!.max, stored + points)
  }
  const use = (points: number) => {
    left -= points
    if (!reserve?.refund || mindscape < reserve.refund.mindscape) return
    spent += points
    store(Math.floor(spent / reserve.refund.per))
    spent %= reserve.refund.per
  }
  const track = (
    { on, afterMs = 0, everyMs }: Points['gains'][number] | PointChange,
    change: (atMs: number) => void
  ) => ({
    on,
    afterMs,
    everyMs,
    change,
    ready: 0,
    counted: new Set<number>(),
  })
  const changes = [
    ...empties.map((empty) => track(empty, () => use(left))),
    ...gains.map((gain) =>
      track(gain, (atMs) => {
        left = Math.min(max, left + gain.points)
        if (ms) lostAt = atMs + ms
      })
    ),
    ...(reserve?.gains ?? []).map((gain) =>
      track(gain, () => store(gain.points))
    ),
    ...(reserve?.turns ?? []).map((turn) =>
      track(turn, () => {
        const points = Math.min(stored, max - left, turn.points ?? max)
        stored -= points
        left += points
      })
    ),
  ]
  let waiting: { atMs: number; change: (atMs: number) => void }[] = []
  return {
    /** The points at an event. Call it for each event in turn */
    at(index: number) {
      const event = events[index]
      const { atMs } = event
      const origin = origins[index]
      for (const tracked of changes) {
        const { on, afterMs, everyMs, change, counted } = tracked
        if (atMs < tracked.ready || !stacksFrom(on, event, index, owned, past))
          continue
        if (everyMs) tracked.ready = atMs + everyMs
        else if (origin !== undefined) {
          if (counted.has(origin)) continue
          counted.add(origin)
        }
        waiting.push({ atMs: atMs + afterMs, change })
      }
      const due = waiting.filter((w) => w.atMs <= atMs)
      if (due.length) waiting = waiting.filter((w) => w.atMs > atMs)
      for (const { atMs: at, change } of due.sort((a, b) => a.atMs - b.atMs)) {
        if (at >= lostAt) left = 0
        change(at)
      }
      if (atMs >= lostAt) left = 0
      return left
    },
    spend: () => use(1),
  }
}

/** What starts and changes an effect, and until when */
function startsOf(
  owned: OwnedRule & { rule: TriggeredRule },
  trial: CombatTrial,
  origins: readonly (number | undefined)[],
  past: History
): Start[] {
  const { rule, actor, mindscape } = owned
  const { fields, anomalies, stuns } = past
  const { on, onField, everyMs = 0, oncePerAction, prolong, end, gauge } = rule
  const usual = rule.ms
  const { durationMs } = trial
  const endOf = (at: number, ms: EffectTime = usual) => {
    if (ms === 'fight') return durationMs
    if (ms === 'stun') return stuns.find((s) => s.to > at)?.to ?? durationMs
    if (ms === 'anomaly') return anomalies.find((a) => covers(a, at))?.to ?? at
    if (ms === 'anomalies') {
      let to = at
      // The next one can come a moment after the Disorder.
      for (const a of anomalies) if (a.from <= to + 50) to = Math.max(to, a.to)
      return to
    }
    if (!onField) return at + ms
    let left = ms
    for (const { member, from, to } of fields) {
      if (member !== actor || to <= at) continue
      const start = Math.max(from, at)
      if (to - start >= left) return start + left
      left -= to - start
    }
    return durationMs
  }
  const startsUse = countUses()
  const starts: Start[] = []
  for (const trigger of on) {
    if (mindscape < (trigger.mindscape ?? 0)) continue
    if (
      'opening' in trigger ||
      ('starts' in trigger && past.startsOf(actor, trigger.starts).has(-1)) ||
      ('enter' in trigger && trial.active === actor && !trigger.offField)
    )
      for (let i = 0; i < (trigger.stacks ?? 1); i++)
        starts.push({
          at: 0,
          index: -1,
          by: actor,
          to: endOf(0, trigger.ms),
        })
  }
  let ready = starts.length ? everyMs : 0
  if (on.some((trigger) => 'bangboo' in trigger))
    for (const at of past.bangboo)
      starts.push({
        at,
        index: before(trial, at),
        by: 'bangboo',
        to: endOf(at),
      })
  const adjust = (
    running: NonNullable<Start['running']>,
    triggers: readonly EffectTrigger[],
    to: (at: number, trigger: EffectTrigger) => number
  ) => {
    for (const [index, event] of trial.events.entries()) {
      const at = event.atMs
      const by = triggers.find((t) => stacksFrom(t, event, index, owned, past))
      if (by) starts.push({ at, index, by: actor, to: to(at, by), running })
    }
  }
  if (prolong) {
    adjust('prolong', [prolong.on], (at) => at)
    const seen = new Set<number>()
    for (const start of starts.splice(0)) {
      const origin = start.running && origins[start.index]
      // Several hits of one action count once.
      if (origin !== undefined && seen.has(origin)) continue
      if (origin !== undefined) seen.add(origin)
      starts.push(start)
    }
  }
  adjust(
    'refresh',
    on.filter((t) => t.refreshes),
    (at, trigger) => endOf(at, trigger.ms)
  )
  const isFull = gauge && fillGauge(gauge, owned, trial, origins, past)
  const counted = new Set<number>()
  /** What's left of fractional stacks */
  const partial = new Map<Start['by'], number>()
  for (const [index, event] of trial.events.entries()) {
    const full = isFull?.(index)
    const at = event.atMs
    if (at < ready || at >= trial.durationMs || full === false) continue
    const origin = origins[index]
    if (
      oncePerAction &&
      (origin === undefined ? !startsUse(event) : counted.has(origin))
    )
      continue
    let best: { stacks: number; trigger: EffectTrigger } | undefined
    for (const trigger of on) {
      if (trigger.refreshes) continue
      const stacks = stacksFrom(trigger, event, index, owned, past)
      if (stacks > (best?.stacks ?? 0)) best = { stacks, trigger }
    }
    if (!best) continue
    isFull?.(index, true)
    if (origin !== undefined) counted.add(origin)
    ready = at + everyMs
    const member =
      event.type === 'hit'
        ? attackerOf(event)
        : 'actor' in event
          ? event.actor
          : actor
    const by = rule.timers === 'trigger' ? best.trigger : member
    // An effect applies to what follows the event that started it.
    const after = best.trigger.needsIt ? index - 1 : index
    let owed = (partial.get(by) ?? 0) + best.stacks
    for (; owed >= 1; owed--)
      starts.push({ at, index: after, by, to: endOf(at, best.trigger.ms) })
    partial.set(by, owed)
  }
  const inOrder = (a: Start, b: Start) => a.at - b.at || a.index - b.index
  if (end) {
    const { on, lingerMs = 0, uses = 1 } = end
    const begun = [...starts]
    adjust('end', on, (at) => at + lingerMs)
    if (uses > 1) {
      let used = new Set<number | Start>()
      const all = starts.splice(0).sort(inOrder)
      for (const start of all) {
        if (begun.includes(start)) used = new Set()
        if (start.running === 'end') {
          used.add(origins[start.index] ?? start)
          if (used.size !== uses) continue
        }
        starts.push(start)
      }
    }
  }
  return starts.sort(inOrder)
}

function levelsOf(
  owned: OwnedRule,
  trial: CombatTrial,
  origins: readonly (number | undefined)[],
  past: History
): Level[] {
  const { rule, actor, mindscape } = owned
  const { fields, anomalies } = past
  const { durationMs } = trial
  if ('while' in rule) {
    const { lingerMs = 0, lingerEveryMs = 0 } = rule
    const state = rule.while
    if (typeof state === 'object' && 'contaminatedBy' in state) {
      const { contaminatedBy } = state
      return past.contaminations.flatMap(({ attribute, ...window }) => {
        const value = contaminatedBy.indexOf(attribute) + 1
        return value ? [{ ...window, value }] : []
      })
    }
    if (state !== 'offField') {
      const windows =
        typeof state === 'string'
          ? past
              .during(actor, state)
              .map(({ from, to }) => ({ from, to: to + lingerMs }))
          : anomalies.filter(
              ({ attribute }) =>
                state.anomaly === 'any' || state.anomaly === attribute
            )
      return levels(windows).map((level) => ({ ...level, value: 1 }))
    }
    let ready = 0
    return fields.flatMap(({ member, from, to }) => {
      if (member !== actor) return [{ from, to, value: 1 }]
      if (!lingerMs || !from || from < ready) return []
      ready = from + lingerEveryMs
      return [{ from, to: Math.min(to, from + lingerMs), value: 1 }]
    })
  }
  const starts = startsOf({ ...owned, rule }, trial, origins, past)
  const { max = 1, before, personal } = rule
  const shared = stackLevels(
    rule,
    starts,
    before && mindscape < before.mindscape ? before.max : max,
    durationMs
  )
  return personal ? personalLevels(shared, starts, past) : shared
}

/** The levels that each member has after their own triggers */
function personalLevels(
  shared: readonly Level[],
  starts: readonly Start[],
  { fields }: History
): Level[] {
  const members = new Set(fields.map(({ member }) => member))
  return [...members].flatMap((onlyFor) => {
    const own = starts.filter(({ by }) => by === onlyFor)
    return levels(own.map(({ at, to }) => ({ from: at, to }))).flatMap(
      (window) =>
        shared.flatMap(({ from, to, ...level }) => {
          const start = Math.max(from, window.from)
          const end = Math.min(to, window.to)
          return start < end
            ? [{ ...level, from: start, to: end, onlyFor }]
            : []
        })
    )
  })
}

/** Everything that the rules need to know about a trial */
function look(
  trial: CombatTrial,
  origins: readonly (number | undefined)[],
  rules: readonly OwnedRule[],
  bangboo?: AttackingBangboo
) {
  const found = new Map<OwnedRule, Level[]>()
  const members = new Map(rules.map((r) => [r.actor, r.mindscape]))
  const states = new Map<string, OwnedRule & { rule: TriggeredRule }>()
  const stateOf = (actor: CharacterKey, state: KitState) => {
    const id = `${actor}:${state}`
    const rule = kitStates[actor]?.[state]
    const mindscape = members.get(actor) ?? 0
    if (rule && !states.has(id))
      states.set(id, { actor, sheet: actor, condition: state, mindscape, rule })
    return states.get(id)
  }
  const started = new Map<OwnedRule, ReadonlySet<number>>()
  const past: History = {
    startsOf(actor, state) {
      const owned = stateOf(actor, state)
      if (!owned) return new Set()
      const known =
        started.get(owned) ??
        new Set(
          startsOf(owned, trial, origins, past).flatMap((s) =>
            s.running ? [] : [s.index]
          )
        )
      started.set(owned, known)
      return known
    },
    during: (actor, state) =>
      (state === 'etherVeil' ? [...members.keys()] : [actor]).flatMap((key) => {
        const owned = stateOf(key, state)
        return owned ? levelsFor(owned) : []
      }),
    ...history(trial, origins),
    bangboo: bangboo ? bangbooTimes(bangboo, trial.durationMs) : [],
    isOn(actor, condition, index) {
      const { atMs } = trial.events[index]
      const owned = rules.find(
        (r) =>
          r.actor === actor && r.sheet === actor && r.condition === condition
      )
      const state = owned ?? stateOf(actor, condition as KitState)
      if (state)
        return levelsFor(state).some(
          (level) =>
            covers(level, atMs) &&
            (level.from < atMs || (level.after ?? -1) < index)
        )
      return trial.events.some(
        (e, i) =>
          i < index &&
          e.type === 'effect' &&
          e.actor === actor &&
          (e.sheet ?? actor) === actor &&
          e.condition === condition &&
          atMs < e.atMs + e.durationMs
      )
    },
  }
  function levelsFor(owned: OwnedRule) {
    const known = found.get(owned)
    if (known) return known
    const levels = levelsOf(owned, trial, origins, past)
    found.set(owned, levels)
    return levels
  }
  return { past, levelsFor }
}

/**
 * Tells whether a hit starts a new use of its skill. Hits without an action, such
 * as those of members who attack by themselves, belong to one use until they add
 * up to more than its rows.
 */
function countUses() {
  const uses = new Map<string, Map<string, number>>()
  return (event: CombatEvent) => {
    if (event.type !== 'hit') return true
    const { owner, share = 1 } = event
    const { name } = event.formula
    const skill = `${owner}.${skillOfRow(name)}`
    const use = uses.get(skill)
    const landed = (use?.get(name) ?? 0) + share
    // Shares are rounded.
    if (use && landed < 1.02) {
      use.set(name, landed)
      return false
    }
    uses.set(skill, new Map([[name, share]]))
    return true
  }
}

/** Add the attacks that answer others by themselves */
function answer(
  trial: CombatTrial,
  origins: readonly (number | undefined)[],
  rules: readonly OwnedRule[],
  followUps: Partial<Record<CharacterKey, readonly FollowUp[]>>
) {
  const { past, levelsFor } = look(trial, origins, rules)
  const members = new Map(rules.map((r) => [r.actor, r]))
  const placed: { event: CombatEvent; origin?: number }[] = trial.events.map(
    (event, i) => ({ event, origin: origins[i] })
  )
  function place(
    owner: CharacterKey,
    row: string,
    atMs: number,
    origin?: number,
    {
      heavy,
      share,
      notCast,
    }: Pick<FollowUpHit, 'heavy' | 'share'> & { notCast?: true } = {}
  ) {
    if (atMs >= trial.durationMs) return
    const formula = damageRef(owner, row)
    placed.push({
      event: {
        type: 'hit',
        owner,
        formula,
        automatic: true,
        atMs,
        ...(share !== undefined && { share }),
        ...(heavy && { heavy }),
        ...(notCast && { notCast }),
      },
      origin,
    })
  }
  const lasts = (actor: CharacterKey, condition: string, atMs: number) =>
    rules.some(
      (r) =>
        r.actor === actor &&
        r.sheet === actor &&
        r.condition === condition &&
        levelsFor(r).some((level) => covers(level, atMs))
    )
  for (const [actor, { mindscape, potential = 0 }] of members)
    for (const followUp of followUps[actor] ?? []) {
      const { row, faster } = followUp
      const { everyMs } =
        faster &&
        ('potential' in faster
          ? potential >= faster.potential
          : mindscape >= faster.mindscape)
          ? faster
          : followUp
      if ('while' in followUp) {
        const during = followUp.while
        const owned = rules.find(
          (r) =>
            r.actor === actor && r.sheet === actor && r.condition === during
        )
        const windows =
          typeof during === 'object'
            ? past.anomalies.filter((a) => a.attribute === during.anomaly)
            : owned
              ? levelsFor(owned)
              : past.during(actor, during as KitState)
        const { restarts = [], hits = [{ afterMs: 0 }], stunRow } = followUp
        const again = trial.events.flatMap((event, i) =>
          restarts.some(
            (on) => stacksFrom(on, event, i, { actor, mindscape }, past) > 0
          )
            ? [event.atMs]
            : []
        )
        for (const { from, to } of windows) {
          const starts = [from, ...again.filter((at) => from < at && at < to)]
          for (const [i, start] of starts.entries()) {
            const until = starts[i + 1] ?? to
            for (let at = start + everyMs; at < until; at += everyMs)
              for (const hit of hits) {
                const lands = at + hit.afterMs
                const stunned =
                  stunRow && past.stuns.some((s) => covers(s, lands))
                place(
                  actor,
                  hit.row ?? (stunned ? stunRow : row),
                  lands,
                  undefined,
                  hit
                )
              }
          }
        }
        continue
      }
      const { on, since, pause, afterMs = 0 } = followUp
      const { stunEveryMs = everyMs } = followUp
      const { dealtByTrigger, except, oncePerAction, heavy, notCast } = followUp
      const { nth = 1, burst = { times: 1, gapMs: 0 }, points } = followUp
      const { hits = [{ afterMs, heavy }] } = followUp
      const purse =
        points &&
        countPoints(points, { actor, mindscape }, trial, origins, past)
      let count = 0
      const startsUse = countUses()
      const answered = new Set<number>()
      let ready = 0
      let started = !since
      let pausedUntil = 0
      const isFrom = (trigger: EffectTrigger, event: CombatEvent, i: number) =>
        stacksFrom(trigger, event, i, { actor, mindscape }, past) > 0
      for (const [index, event] of trial.events.entries()) {
        const { atMs } = event
        started ||= since!.some((trigger) => isFrom(trigger, event, index))
        if (pause && isFrom(pause.on, event, index))
          pausedUntil = atMs + pause.ms
        const left = purse?.at(index) ?? 1
        if (!started || atMs < Math.max(ready, pausedUntil) || left < 1)
          continue
        if (!on.some((trigger) => isFrom(trigger, event, index))) continue
        if (event.type === 'hit') {
          if (except && isRow(except, event.formula.name)) continue
          const origin = origins[index]
          if (oncePerAction) {
            if (origin === undefined ? !startsUse(event) : answered.has(origin))
              continue
            if (origin !== undefined) answered.add(origin)
          }
        }
        if (++count % nth) continue
        const stunned = past.stuns.some((s) => covers(s, atMs))
        ready = atMs + (stunned ? stunEveryMs : everyMs)
        const owner =
          dealtByTrigger && event.type === 'hit' ? event.owner : actor
        purse?.spend()
        for (let i = 0; i < burst.times; i++)
          for (const hit of hits) {
            const at = atMs + hit.afterMs + i * burst.gapMs
            if (!hit.with || lasts(actor, hit.with, at))
              place(owner, hit.row ?? row, at, origins[index], {
                ...hit,
                notCast,
              })
          }
      }
    }
  if (placed.length === trial.events.length) return { trial, origins }
  placed.sort((a, b) => a.event.atMs - b.event.atMs)
  return {
    trial: { ...trial, events: placed.map(({ event }) => event) },
    origins: placed.map(({ origin }) => origin),
  }
}

/**
 * Add the effects that follow from the actions, hits, Anomalies and Stuns of a
 * trial, and the attacks that answer them. An effect starts after the event that
 * causes it, so an attack that grants a buff on hit doesn't profit from it yet.
 */
export function timeEffects(
  played: CombatTrial,
  playedOrigins: readonly (number | undefined)[],
  rules: readonly OwnedRule[],
  followUps: Partial<Record<CharacterKey, readonly FollowUp[]>> = {},
  bangboo?: AttackingBangboo
): { trial: CombatTrial; origins: (number | undefined)[] } {
  const { trial, origins } = answer(played, playedOrigins, rules, followUps)
  const { levelsFor } = look(trial, origins, rules, bangboo)
  const placed: {
    event: CombatEvent
    origin?: number
    /** Position among the original events. Halves come after their cause */
    rank: number
  }[] = trial.events.map((event, i) => ({ event, origin: origins[i], rank: i }))
  for (const owned of rules) {
    const { actor, sheet, condition } = owned
    const levels = levelsFor(owned)
    const choice = 'level' in owned.rule ? owned.rule.level : undefined
    for (const [i, level] of levels.entries()) {
      const { from, to, value, after = -1, onlyFor } = level
      const next = levels[i + 1]
      if (from >= trial.durationMs || to <= from) continue
      placed.push({
        event: {
          type: 'effect',
          atMs: from,
          actor,
          ...(sheet !== actor && { sheet }),
          condition,
          value: choice ?? value,
          // The hit that changes the stacks still profits from the old ones, so
          // those stay until the new ones replace them.
          durationMs:
            Math.min(to, trial.durationMs) -
            from +
            (next?.from === to &&
            next.onlyFor === onlyFor &&
            to < trial.durationMs
              ? 1
              : 0),
          ...(onlyFor && { onlyFor }),
        },
        origin: after < 0 ? undefined : origins[after],
        rank: after < 0 ? -1 : after + 0.5,
      })
    }
  }
  placed.sort((a, b) => a.event.atMs - b.event.atMs || a.rank - b.rank)
  return {
    trial: { ...trial, events: placed.map(({ event }) => event) },
    origins: placed.map(({ origin }) => origin),
  }
}
