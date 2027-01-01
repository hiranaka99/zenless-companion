import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { FormulaRef } from '../persistence'
import {
  type AgentActions,
  actionKind,
  type SquadRotation,
  squadRotation,
} from './agentActions'
import { availableActions } from './availableActions'
import { type RotationResult, replayRotation } from './compare'
import { rowOfBuild } from './damageRef'
import {
  countedResources,
  type Enemy,
  enemyEvents,
  recordedEnemy,
} from './enemy'
import type { squadReplayer } from './formulas'
import { kitResources } from './kitResources'
import { type NotSimulated, notSimulated } from './notSimulated'
import {
  type HitTable,
  type Plan,
  type PlannedVisit,
  type Walk,
  type WalkRules,
  waitsFor,
  walkPlan,
} from './planWalker'
import { type CombatRecord, type HitResult, sharesOf } from './replay'
import type { Rotation, ScheduledEvent } from './rotation'

export type GenerateOptions = {
  squad: readonly {
    key: CharacterKey
    /** Defaults to 0 */
    mindscape?: number
    /** Without recordings, a member only adds their passive buffs */
    actions?: AgentActions
  }[]
  /** Length of the fight */
  durationMs?: number
  enemy?: Enemy
  /** How many rotations to try. More take longer and find better ones */
  tries?: number
  /** Another number searches in another order */
  seed?: number
  /** Return true to stop with the best rotation so far */
  onProgress?: (done: number, best: number) => boolean | undefined
}

export type GeneratedRotation = {
  rotation: Rotation
  result: RotationResult
  plan: Plan
  /** Who did what, and when */
  visits: Walk['visits']
  /** Damage of the best rotation after each try */
  history: number[]
  notSimulated: NotSimulated[]
  /** Recorded actions that these builds don't have, like `Soldier11.…` */
  unavailable: string[]
} & Pick<SquadRotation, 'unsteady' | 'unknownCosts'>

/** Small and repeatable. https://en.wikipedia.org/wiki/Linear_congruential_generator */
function randomizer(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 32
  }
}

const stunsOf = (caused: readonly ScheduledEvent[]) =>
  caused.flatMap((e) => {
    if (e.type !== 'stun') return []
    const from = typeof e.atMs === 'number' ? e.atMs : e.atMs.ms
    return [{ from, to: from + e.durationMs }]
  })

type LedgerPart = readonly Pick<CombatRecord, 'event' | 'hit' | 'stunned'>[]

/** Averages of what the rows did, from replays */
function hitTable(): HitTable & {
  learn: (ledger: LedgerPart, isBase?: true) => void
} {
  type Sum = {
    share: number
    dazeShare: number
    buildupShare: number
    damage: number
    daze: number
    buildup: number
    attribute?: string
  }
  type Row = { normal: HitResult; stunned: HitResult; seen: boolean }
  const base = new Map<string, HitResult>()
  const rows = new Map<CharacterKey, Map<FormulaRef, Partial<Row>>>()
  /** How much more than without buffs the rows of a member deal */
  const boost = new Map<string, number>()
  const state = (stunned: boolean) => (stunned ? 'stunned' : 'normal')
  const rowOf = (owner: CharacterKey, formula: FormulaRef) => {
    const own = rows.get(owner) ?? new Map<FormulaRef, Partial<Row>>()
    rows.set(owner, own)
    const row = own.get(formula) ?? {}
    own.set(formula, row)
    return row
  }
  const idOf = (owner: CharacterKey, { name }: FormulaRef) => `${owner}.${name}`
  return {
    get(owner, formula, stunned) {
      const row = rowOf(owner, formula)
      const name = state(stunned)
      if (row[name]) return row[name]
      const plain = base.get(idOf(owner, formula))
      if (!plain) return undefined
      const factor = boost.get(`${owner}.${name}`) ?? 1
      const result = { ...plain, damage: plain.damage * factor }
      return result
    },
    learn(ledger, isBase) {
      const sums = new Map<
        FormulaRef,
        { owner: CharacterKey; normal?: Sum; stunned?: Sum }
      >()
      const all = new Map<string, { real: number; plain: number }>()
      for (const { event, hit, stunned } of ledger) {
        if (event.type !== 'hit' || !hit) continue
        const { owner, formula } = event
        const { share, dazeShare, buildupShare } = sharesOf(event)
        const sum = sums.get(formula) ?? { owner }
        sums.set(formula, sum)
        const name = state(stunned)
        const part = (sum[name] ??= {
          share: 0,
          dazeShare: 0,
          buildupShare: 0,
          damage: 0,
          daze: 0,
          buildup: 0,
          attribute: hit.attribute,
        })
        part.share += share
        part.dazeShare += dazeShare
        part.buildupShare += buildupShare
        part.damage += hit.damage
        part.daze += hit.daze ?? 0
        part.buildup += hit.buildup ?? 0
      }
      for (const [formula, sum] of sums)
        for (const name of ['normal', 'stunned'] as const) {
          const part = sum[name]
          if (!part) continue
          const { owner } = sum
          const result = {
            damage: part.damage / part.share,
            daze: part.dazeShare ? part.daze / part.dazeShare : 0,
            buildup: part.buildupShare ? part.buildup / part.buildupShare : 0,
            attribute: part.attribute,
          }
          const id = idOf(owner, formula)
          if (isBase) base.set(id, result)
          else {
            rowOf(owner, formula)[name] = result
            const plain = base.get(id)
            if (!plain?.damage) continue
            const total = all.get(`${owner}.${name}`) ?? { real: 0, plain: 0 }
            total.real += part.damage
            total.plain += plain.damage * part.share
            all.set(`${owner}.${name}`, total)
          }
        }
      for (const [id, { real, plain }] of all) boost.set(id, real / plain)
    },
  }
}

/**
 * Players used some EX Special Attacks after all kinds of attacks, but never at
 * the start of a visit. They need no certain attack before them, so also add
 * what players did from there on.
 */
function withOpeners(visits: AgentActions['visits']) {
  const before = new Map<string, Set<string | undefined>>()
  for (const { actions } of visits)
    for (const [i, name] of actions.entries()) {
      if (actionKind(name) !== 'exSpecial') continue
      const kinds = before.get(name) ?? new Set()
      before.set(name, kinds)
      kinds.add(i ? actionKind(actions[i - 1]) : 'none')
    }
  const openers = [...before].flatMap(([name, kinds]) =>
    kinds.size >= 3 && !kinds.has('none') ? [name] : []
  )
  return [
    ...visits,
    ...openers.flatMap((name) =>
      visits.flatMap(({ actions, afterMs, uses }) => {
        const at = actions.indexOf(name)
        if (at < 0) return []
        const rest = afterMs?.slice(at)
        return [
          {
            actions: actions.slice(at),
            ...(rest?.length && { afterMs: rest }),
            uses,
          },
        ]
      })
    ),
  ]
}

/** Most visits in a list */
const longestList = 14
/** Estimates for every replay */
const ideasPerTry = 250
/** Short searches at the start */
const searches = 4
/** Random plans to choose the start of each from */
const starts = 60
/** Ways to combine two plans */
const mixes = 20
/** The loss that a search accepts at first, to get out of dead ends */
const firstSlack = 0.04
/** Rotations to repeat with exact Stuns at the end */
const finalists = 4

/**
 * Look for a strong rotation. It is built from what players did in recorded
 * fights, so it can't find a trick that nobody recorded, and it is the best of
 * those that it tried, not the best possible one.
 */
export function generateRotation(
  replayer: ReturnType<typeof squadReplayer>,
  { onProgress, ...options }: GenerateOptions
): GeneratedRotation {
  const search = searchRotation(replayer, options)
  let step = search.next()
  while (!step.done)
    step = search.next(!!onProgress?.(step.value.done, step.value.best))
  return step.value
}

export type SearchProgress = {
  done: number
  /** Damage of the best rotation so far */
  best: number
}

/**
 * The same search, which pauses after every try. Pass `true` to `next` to stop
 * with the best rotation so far.
 */
export function* searchRotation(
  replayer: ReturnType<typeof squadReplayer>,
  {
    squad: recorded,
    durationMs = 120000,
    enemy = recordedEnemy,
    tries = 45,
    seed = 1,
  }: Omit<GenerateOptions, 'onProgress'>
): Generator<SearchProgress, GeneratedRotation, boolean | undefined> {
  const random = randomizer(seed)
  const pick = <T>(list: readonly T[]) =>
    list[Math.floor(random() * list.length)]

  const unavailable: string[] = []
  const squad = recorded.map((member) => {
    const { key, actions } = member
    if (!actions) return member
    const own = availableActions(actions, (formula) =>
      rowOfBuild(key, formula, replayer.available)
    )
    unavailable.push(...own.unavailable.map((name) => `${key}.${name}`))
    return { ...member, actions: own.actions }
  })
  const known = squad.map(({ key, actions }) => ({
    key,
    visits: withOpeners(actions?.visits ?? []).map(
      ({
        actions: names,
        afterMs = [],
        uses,
      }): PlannedVisit & { uses: number } => ({
        key,
        actions: names.map((name) => `${key}.${name}`),
        afterMs,
        uses,
      })
    ),
  }))
  const members = known.filter(({ visits }) => visits.length)
  if (!members.length) throw new Error('No recorded visits for this squad')

  const all = [
    ...new Set(members.flatMap((m) => m.visits.flatMap((v) => v.actions))),
  ]
  const {
    rotation: { steps: _, ...parts },
    unsteady,
    unknownCosts,
  } = squadRotation({ squad, steps: all.map((action) => ({ action })) })
  const base = { ...parts, durationMs }

  // What every row does without buffs, until replays know better
  const hits = hitTable()
  const rows = new Map(
    [
      ...Object.values(base.actions).flatMap(({ events }) => events),
      ...(base.background ?? []).map(({ event }) => event),
    ].flatMap((event) =>
      event.type === 'hit' ? [[event.formula, event.owner] as const] : []
    )
  )
  const rest = replayer.replay(
    {
      active: squad[0].key,
      durationMs: 1000,
      resources: squad.map(({ key }) => ({
        owner: key,
        key: 'energy',
        initial: 0,
        cap: 1000,
        perSecond: 'enerRegen',
      })),
      events: [...rows].map(([formula, owner]) => ({
        type: 'hit',
        atMs: 0,
        owner,
        formula,
        settings: replayer.needs(owner, formula),
      })),
    },
    replayer.conditions().filter((c) => c.rule)
  )
  if (rest.failure) throw new Error(rest.failure.reason)
  hits.learn(rest.ledger, true)
  const kits = squad.map((m) => ({ key: m.key, kit: kitResources(m, squad) }))
  const rules: WalkRules = {
    base,
    enemy,
    hits,
    anomalies: replayer.anomalies(),
    perMinute: Object.fromEntries(
      squad.flatMap(({ key, actions }) =>
        Object.entries(actions?.actions ?? {}).map(([name, action]) => [
          `${key}.${name}`,
          action.perMinute,
        ])
      )
    ),
    leads: Object.fromEntries(
      squad.flatMap(({ key, actions }) =>
        Object.entries(actions?.actions ?? {}).flatMap(([name, { leadMs }]) =>
          leadMs ? [[`${key}.${name}`, leadMs]] : []
        )
      )
    ),
    inPlace: new Set(
      squad.flatMap(({ key, actions }) =>
        Object.entries(actions?.actions ?? {}).flatMap(([name, { inPlace }]) =>
          inPlace ? [`${key}.${name}`] : []
        )
      )
    ),
    openings: Object.fromEntries(
      kits.map(({ key, kit }) => [key, kit.openings])
    ),
    needs: Object.fromEntries(
      kits.flatMap(({ key, kit }) =>
        Object.entries(kit.needs).map(([name, needs]) => [
          `${key}.${name}`,
          needs,
        ])
      )
    ),
    during: Object.fromEntries(
      kits.flatMap(({ key, kit }) =>
        Object.entries(kit.during).map(([name, state]) => [
          `${key}.${name}`,
          { ...state, after: `${key}.${state.after}` },
        ])
      )
    ),
    regen: Object.fromEntries(
      rest.balances.map(({ owner, generated }) => [owner, generated])
    ),
  }

  type Tried = {
    plan: Plan
    walk: Walk
    damage: number
    result: RotationResult
  }
  const seen = new Set<string>()
  const counted = countedResources(base.resources)
  type Walked = { plan: Plan; walk: Walk; id: string }
  function walked(plan: Plan): Walked {
    const walk = walkPlan(plan, rules)
    return { plan, walk, id: JSON.stringify(walk.steps) }
  }
  function tryPlan({ plan, walk, id }: Walked): Tried {
    seen.add(id)
    const { active, steps, caused } = walk
    const replay = (events: readonly ScheduledEvent[]) => {
      const result = replayRotation(replayer, {
        ...base,
        active,
        steps,
        events,
      })
      hits.learn(result.ledger)
      return result
    }
    const result = replay(caused)
    if (result.failure) return { plan, walk, damage: result.damage, result }
    // Some hits only happen in a replay, such as Vivian's Featherblooms. What
    // the enemy suffers from them can be a third of the damage.
    const exact = enemyEvents(result.ledger, enemy, counted, rules.anomalies)
    const missed = worth(exact) - worth(caused)
    if (Math.abs(missed) > 0.01 * result.damage) {
      const again = replay(exact)
      if (!again.failure)
        return { plan, walk, damage: again.damage, result: again }
    }
    return { plan, walk, damage: result.damage + missed, result }
  }
  /** Damage that the enemy suffers, by the averages so far */
  function worth(events: readonly ScheduledEvent[]) {
    const stuns = stunsOf(events)
    let damage = 0
    for (const event of events) {
      if (event.type !== 'hit') continue
      const at = typeof event.atMs === 'number' ? event.atMs : event.atMs.ms
      if (at >= durationMs) continue
      const stunned = stuns.some((s) => s.from <= at && at < s.to)
      const row = hits.get(event.owner, event.formula, stunned)
      damage += event.stored ?? (row?.damage ?? 0) * (event.share ?? 1)
    }
    return damage
  }

  const isChain = (v: PlannedVisit) =>
    actionKind(v.actions[0].split('.')[1]) === 'chain'
  /** Visits that wait for an attack of the enemy, or for a resource */
  const waiting = members.flatMap(({ visits }) =>
    visits.filter((v) => !isChain(v) && waitsFor(base.actions[v.actions[0]]))
  )
  const lists = ['normal', 'stunned', 'first'] as const
  const chainsAnytime = Object.values(rules.openings ?? {}).some((list) =>
    list.some(({ gives }) => gives === 'chain')
  )
  const anyVisit = (list: (typeof lists)[number]): PlannedVisit => {
    if (list === 'first') return pick(waiting)
    const { visits } = pick(members)
    const fitting = visits.filter(
      (v) => list === 'stunned' || chainsAnytime || !isChain(v)
    )
    const found = pick(fitting.length ? fitting : visits)
    // Leaving early is always possible.
    return random() < 0.25 ? cut(found) : found
  }
  function cut(visit: PlannedVisit): PlannedVisit {
    const length = 1 + Math.floor(random() * visit.actions.length)
    return {
      key: visit.key,
      actions: visit.actions.slice(0, length),
      afterMs: visit.afterMs.slice(0, length - 1),
    }
  }

  /** Actions that cost something, so when to use them matters */
  const costly = all.filter(
    (id) => Object.keys(base.actions[id].costs ?? {})[0]
  )

  function change(plan: Plan): Plan {
    const { saved = [] } = plan
    if (costly.length && random() < 0.12) {
      const id = pick(costly)
      return {
        ...plan,
        saved: saved.includes(id)
          ? saved.filter((other) => other !== id)
          : [...saved, id],
      }
    }
    const name = pick(waiting.length ? lists : lists.slice(0, 2))
    const list = [...(plan[name] ?? [])]
    const at = Math.floor(random() * list.length)
    const kind = random()
    if (!list.length || (kind < 0.35 && list.length < longestList))
      list.splice(Math.floor(random() * (list.length + 1)), 0, anyVisit(name))
    else if (kind < 0.6) list[at] = anyVisit(name)
    else if (kind < 0.75) {
      if (name !== 'normal' || list.length > 1) list.splice(at, 1)
    } else if (kind < 0.85) list[at] = cut(list[at])
    else {
      const [moved] = list.splice(at, 1)
      list.splice(Math.floor(random() * (list.length + 1)), 0, moved)
    }
    return { ...plan, [name]: list }
  }

  /** The most usual visits, and those with an Ultimate or EX Special Attack */
  function usual(): Plan {
    const has = (kind: string) => (v: PlannedVisit) =>
      v.actions.some((id) => actionKind(id.split('.')[1]) === kind)
    const normal = members.flatMap(({ visits }) => {
      const free = visits.filter((v) => !isChain(v))
      return [
        ...new Set(
          [free.find(has('ult')), free.find(has('exSpecial')), free[0]].filter(
            (v) => v !== undefined
          )
        ),
      ]
    })
    return {
      normal: normal.length ? normal : members.map((m) => m.visits[0]),
      stunned: members.flatMap(({ visits }) => visits.find(isChain) ?? []),
      first: ['defensiveAssist', 'ult'].flatMap((kind) =>
        members.flatMap(
          ({ key }) =>
            waiting.find(
              (v) =>
                v.key === key && actionKind(v.actions[0].split('.')[1]) === kind
            ) ?? []
        )
      ),
    }
  }

  /** Something else to start from */
  function anyPlan(): Plan {
    const some = (name: (typeof lists)[number], least: number) =>
      Array.from({ length: least + Math.floor(random() * 5) }, () =>
        anyVisit(name)
      )
    return {
      normal: some('normal', 3),
      stunned: some('stunned', 3),
      first: waiting.length ? some('first', 0) : [],
    }
  }

  /**
   * Improve a plan step by step. This only uses estimates, which take a small
   * part of the time of a replay and are close once the hit table knows the
   * buffs of a similar rotation.
   */
  function improve(from: Walked, slack: number): Walked {
    let now = from
    let found: Walked | undefined
    for (let i = 0; i < ideasPerTry; i++) {
      let plan = change(now.plan)
      // One change is often too small a step to get anywhere.
      while (random() < 0.4) plan = change(plan)
      const idea = walked(plan)
      // Accept small losses, to get out of dead ends.
      const least = now.walk.damage * (1 - slack * random() ** 2)
      if (idea.walk.damage >= least) now = idea
      if (!seen.has(idea.id) && idea.walk.damage > (found?.walk.damage ?? 0))
        found = idea
    }
    return found ?? now
  }

  /** One change that costs little by the estimate */
  function vary(from: Walked): Walked {
    let last = from
    for (let i = 0; i < ideasPerTry; i++) {
      last = walked(change(from.plan))
      if (!seen.has(last.id) && last.walk.damage > 0.95 * from.walk.damage)
        break
    }
    return last
  }

  /** The best of a few ways to put two plans together, by the estimate */
  function mix(one: Plan, two: Plan): Walked {
    const join = (name: (typeof lists)[number]) => {
      const [a, b] = random() < 0.5 ? [one, two] : [two, one]
      const [start = [], end = []] = [a[name], b[name]]
      if (random() < 0.5) return start
      const until = Math.floor(random() * (start.length + 1))
      const from = Math.floor(random() * (end.length + 1))
      return [...start.slice(0, until), ...end.slice(from)].slice(
        0,
        longestList
      )
    }
    return strongest(mixes, () => {
      const normal = join('normal')
      return walked({
        normal: normal.length ? normal : one.normal,
        stunned: join('stunned'),
        first: join('first'),
        saved: pick([one, two]).saved,
      })
    })
  }
  const strongest = (count: number, idea: () => Walked) =>
    Array.from({ length: count }, idea).reduce((a, b) =>
      b.walk.damage > a.walk.damage ? b : a
    )

  const history: number[] = []
  let best = tryPlan(walked(usual()))
  /** The strongest ones so far, best first */
  let top = [best]
  let stopped = false

  /** Replay a changed rotation, and keep it if it is one of the best */
  function* attempt(
    idea: Walked
  ): Generator<SearchProgress, Tried, boolean | undefined> {
    const next = tryPlan(idea)
    if (next.damage > best.damage) best = next
    top = [...top, next].sort((a, b) => b.damage - a.damage).slice(0, finalists)
    history.push(best.damage)
    if (yield { done: history.length, best: best.damage }) stopped = true
    return next
  }
  // The table knows more now than when the plan was walked. Estimates don't know
  // what a buff is worth, so also try changes that they don't reject outright.
  const changed = ({ plan }: Tried, slack: number) =>
    random() < 0.25 ? vary(walked(plan)) : improve(walked(plan), slack)

  /** Improve one rotation, with up to this many replays */
  function* search(
    start: Tried,
    replays: number
  ): Generator<SearchProgress, Tried, boolean | undefined> {
    let current = start
    let own = start
    for (let i = 0; i < replays && !stopped; i++) {
      const slack = firstSlack * (1 - i / replays)
      const next = yield* attempt(changed(current, slack))
      if (next.damage > current.damage * (1 - slack * random())) current = next
      if (next.damage > own.damage) own = next
    }
    return own
  }

  /** Improve several rotations, and combine what they do well */
  function* combine(
    pool: Tried[],
    replays: number
  ): Generator<SearchProgress, void, boolean | undefined> {
    for (let i = 0; i < replays && !stopped; i++) {
      const part = i / replays
      const slack = firstSlack * (1 - part)
      pool.sort((a, b) => b.damage - a.damage)
      // The last ones all go to the best rotation.
      const at = part > 0.7 ? 0 : Math.floor(random() ** 2 * pool.length)
      const parent = pool[at]
      const others = pool.filter((other) => other !== parent)
      const next = yield* attempt(
        part <= 0.7 && others.length && random() < 0.3
          ? improve(mix(parent.plan, pick(others).plan), slack)
          : changed(parent, slack)
      )
      // It replaces its parent, so that the pool doesn't fill up with rotations
      // that are nearly the same.
      if (next.damage > parent.damage) pool[at] = next
    }
  }

  // Where a search ends depends on where it starts, so begin with a few short
  // ones.
  const short = Math.floor(tries / 2 / searches)
  const pool = [yield* search(best, short)]
  while (pool.length < searches && !stopped)
    pool.push(
      yield* search(tryPlan(strongest(starts, () => walked(anyPlan()))), short)
    )
  yield* combine(pool, tries - searches * short)
  const playable = top.flatMap((tried) => settle(tried) ?? [])
  if (!playable.length) throw new Error('No playable rotation found')
  // Rather one whose Stuns are certain
  const [settled] = playable.sort(
    (a, b) =>
      Number(b.result.settled) - Number(a.result.settled) ||
      b.result.damage - a.result.damage
  )
  return {
    ...settled,
    history,
    unsteady,
    unknownCosts,
    notSimulated: notSimulated(recorded),
    unavailable,
  }

  /**
   * The walk only estimated when the enemy is Stunned. Repeat it with the Stuns
   * of the exact replay, until both agree.
   */
  function settle({ plan, walk }: Tried) {
    let exact: ReturnType<typeof play> | undefined
    let steps = walk
    let reserve = rules.reserve ?? 0.02
    let failedAt = -1
    for (let pass = 0; pass < 12; pass++) {
      const next = play(steps)
      const { failure } = next.result
      if (failure) {
        // The next walk knows what this replay gave, so it should get further.
        if (failure.event.atMs <= failedAt) reserve += 0.05
        failedAt = failure.event.atMs
      } else if (!exact || next.result.damage > exact.result.damage)
        exact = next
      const stuns = [
        ...stunsOf(next.result.caused ?? []),
        // A failed replay stops early, so go on with the ones that it expected.
        ...(failure
          ? stunsOf(steps.caused).filter((s) => s.from > failure.event.atMs)
          : []),
      ]
      hits.learn(next.result.ledger)
      const again = walkPlan(plan, {
        ...rules,
        reserve,
        stuns,
        replayed: {
          steps: steps.steps,
          caused: next.result.caused ?? [],
          untilMs: failure?.event.atMs ?? durationMs,
        },
      })
      if (
        !failure &&
        JSON.stringify(again.steps) === JSON.stringify(steps.steps)
      )
        break
      steps = again
    }
    return exact

    function play({ active, steps, visits, caused }: Walk) {
      const rotation: Rotation = { ...base, active, steps, enemy }
      const result = replayRotation(replayer, rotation, undefined, caused)
      return { plan, rotation, result, visits }
    }
  }
}
