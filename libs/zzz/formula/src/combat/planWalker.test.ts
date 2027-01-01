import '../data/testCalculator'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { DamageType } from '../data/util'
import { damageRef } from './damageRef'
import type { Enemy } from './enemy'
import { type PlannedVisit, type WalkRules, walkPlan } from './planWalker'
import { compileRotation, type RotationAction } from './rotation'

const enemy: Enemy = {
  daze: 100,
  stunMs: 6000,
  buildup: { physical: [1e9], wind: [1e9], other: [1e9] },
  chainAttacks: 2,
  attackEveryMs: 3000,
  parryEveryMs: 3000,
}
const rows = {
  Soldier11: damageRef('Soldier11', 'BasicAttackFireSuppression_0'),
  Norma: damageRef('Norma', 'SpecialAttackTargetPractice_0'),
  Lucy: damageRef('Lucy', 'EXSpecialAttackHomeRun_0'),
}
type Member = keyof typeof rows

const action = (
  actor: Member,
  kind: DamageType,
  extra: Partial<Extract<RotationAction, { timing: 'assumed' }>> = {}
): RotationAction => ({
  actor,
  kind,
  durationMs: 1000,
  events: [{ type: 'hit', atMs: 100, owner: actor, formula: rows[actor] }],
  timing: 'assumed',
  ...extra,
})
const members: Member[] = ['Soldier11', 'Norma', 'Lucy']
const kinds = [
  'basic',
  'chain',
  'ult',
  'defensiveAssist',
  'dodgeCounter',
  'assistFollowUp',
]
const actions = Object.fromEntries(
  members.flatMap((key) =>
    kinds.map((kind) => [
      `${key}.${kind}`,
      action(key, kind as DamageType, {
        ...(kind === 'ult' && { costs: { decibels: 3000 } }),
      }),
    ])
  )
)
const visit = (
  key: Member,
  names: string[],
  afterMs = names.slice(1).map(() => 1000)
): PlannedVisit => ({
  key,
  actions: names.map((name) => `${key}.${name}`),
  afterMs,
})
const rules = (
  daze: number,
  extra: Partial<WalkRules> = {},
  initial = 0
): WalkRules => ({
  base: {
    active: 'Soldier11',
    durationMs: 12000,
    actions,
    resources: members.map((owner) => ({
      owner,
      key: 'decibels',
      initial,
      cap: 3000,
    })),
  },
  enemy,
  perMinute: {},
  regen: {},
  hits: { get: () => ({ damage: 10, daze }) },
  ...extra,
})
const played = (walk: ReturnType<typeof walkPlan>, kind: string) =>
  walk.visits.flatMap((v) =>
    v.actions.flatMap((id) => (id.endsWith(`.${kind}`) ? [v] : []))
  )

it('uses Chain Attacks only in a Stun, and no more than the enemy allows', () => {
  const plan = {
    normal: [visit('Soldier11', ['basic']), visit('Lucy', ['chain'])],
    stunned: [visit('Norma', ['chain']), visit('Lucy', ['chain'])],
  }
  const chains = played(walkPlan(plan, rules(40)), 'chain')
  // The Stun starts at 2101 and ends at 8101.
  expect(chains.map((v) => [v.key, v.stunned])).toEqual([
    ['Norma', true],
    ['Lucy', true],
  ])
  expect(played(walkPlan(plan, rules(0)), 'chain')).toEqual([])
})

it('waits for what the first attack of a visit has to charge', () => {
  const plan = {
    normal: [visit('Soldier11', ['basic', 'basic']), visit('Norma', ['basic'])],
    stunned: [],
  }
  const firstVisits = (leads?: WalkRules['leads']) =>
    walkPlan(plan, rules(0, { leads })).visits.slice(1, 4)
  const plain = firstVisits()
  const charged = firstVisits({ 'Norma.basic': 700 })
  // Norma's own visit starts as before, and everything after it moves.
  expect(charged[0].key).toBe('Norma')
  expect(charged[1].atMs - plain[1].atMs).toBe(700)
  // Only the first attack of a visit waits.
  const [, next] = firstVisits({ 'Soldier11.basic': 700 }).slice(1)
  expect(next.atMs - plain[2].atMs).toBe(700 * 2)
})

it('knows what an exact replay gave until a step differs', () => {
  const charged = action('Soldier11', 'exSpecial', { costs: { charge: 1 } })
  const plan = {
    normal: [visit('Soldier11', ['basic']), visit('Soldier11', ['charged'])],
    stunned: [],
  }
  const { base, ...rest } = rules(0)
  const walk = (replayed?: WalkRules['replayed']) =>
    walkPlan(plan, {
      ...rest,
      base: {
        ...base,
        actions: { ...actions, 'Soldier11.charged': charged },
        resources: [{ owner: 'Soldier11', key: 'charge', initial: 0, cap: 1 }],
      },
      replayed,
    })
  const usesAt = (replayed?: WalkRules['replayed']) =>
    played(walk(replayed), 'charged').map((v) => v.atMs)
  const { steps } = walk()
  const caused = [500, 4500].map((atMs) => ({
    type: 'gain' as const,
    atMs,
    owner: 'Soldier11' as const,
    key: 'charge',
    amount: 1,
  }))
  expect(usesAt()).toEqual([])
  // The first gain makes the second step another one, so the later gain isn't
  // certain any more.
  expect(usesAt({ steps, caused, untilMs: 12000 })).toEqual([1000])
  // It stopped before the first gain.
  expect(usesAt({ steps, caused, untilMs: 400 })).toEqual([])
  const again = walk({ steps, caused, untilMs: 12000 })
  expect(usesAt({ steps: again.steps, caused, untilMs: 12000 }).length).toBe(2)
})

it('answers an attack only when there is one, and follows up only then', () => {
  const plan = {
    normal: [
      visit('Norma', ['assistFollowUp']),
      visit('Norma', ['defensiveAssist', 'assistFollowUp']),
      visit('Lucy', ['basic']),
    ],
    stunned: [],
  }
  const walk = walkPlan(plan, rules(0))
  const parries = played(walk, 'defensiveAssist')
  expect(played(walk, 'assistFollowUp')).toEqual(parries)
  expect(parries.length).toBeGreaterThan(1)
  for (const [i, { atMs }] of parries.entries())
    if (i) expect(atMs - parries[i - 1].atMs).toBeGreaterThanOrEqual(3000)
})

it('does what waits for something as soon as it is possible', () => {
  const plan = {
    normal: [visit('Soldier11', ['basic']), visit('Norma', ['basic'])],
    stunned: [],
  }
  const first = [visit('Lucy', ['defensiveAssist']), visit('Norma', ['ult'])]
  const calm = walkPlan({ ...plan, first }, rules(0, {}, 3000))
  // Lucy parries every attack, and Norma has the Decibels at the start.
  const parries = played(calm, 'defensiveAssist')
  expect(parries.map((v) => v.key)).toEqual(['Lucy', 'Lucy', 'Lucy', 'Lucy'])
  expect(played(calm, 'ult')).toHaveLength(1)
  expect(played(walkPlan(plan, rules(0, {}, 3000)), 'ult')).toEqual([])
  // A Stun has a list of its own.
  const stunned = walkPlan({ ...plan, first }, rules(100, {}, 3000))
  for (const visit of stunned.visits.filter((v) => v.stunned))
    expect(visit.actions).toEqual([`${visit.key}.basic`])
})

it('leaves some attacks that nobody can parry, and none during a Stun', () => {
  const plan = {
    normal: [
      visit('Norma', ['defensiveAssist']),
      visit('Norma', ['dodgeCounter']),
      visit('Lucy', ['basic']),
    ],
    stunned: [],
  }
  const { base } = rules(0)
  const walk = (daze: number) =>
    walkPlan(
      plan,
      rules(daze, {
        base: { ...base, durationMs: 30000 },
        enemy: { ...enemy, daze: 500, parryEveryMs: 5000 },
      })
    )
  const calm = walk(0)
  const parries = played(calm, 'defensiveAssist').map((v) => v.atMs)
  const counters = played(calm, 'dodgeCounter').map((v) => v.atMs)
  const answers = [...parries, ...counters].sort((a, b) => a - b)
  expect(counters.length).toBeGreaterThan(0)
  for (const [i, at] of answers.entries())
    if (i) expect(at - answers[i - 1]).toBeGreaterThanOrEqual(3000)
  for (const [i, at] of parries.entries())
    if (i) expect(at - parries[i - 1]).toBeGreaterThanOrEqual(5000)

  const stunned = walk(100)
  const stun = stunned.caused.find((e) => e.type === 'stun')
  const from = Number(stun?.atMs)
  const later = played(stunned, 'defensiveAssist').map((v) => v.atMs)
  const before = later.filter((at) => at < from).at(-1)
  const after = later.find((at) => at > from)
  // The wait goes on after the Stun.
  expect(Number(after) - Number(before)).toBeGreaterThanOrEqual(5000 + 6000)
})

it('saves actions for a Stun, and spends only what there is', () => {
  const plan = {
    normal: [visit('Lucy', ['ult']), visit('Soldier11', ['basic'])],
    stunned: [visit('Lucy', ['ult']), visit('Soldier11', ['basic'])],
  }
  expect(played(walkPlan(plan, rules(40)), 'ult')).toEqual([])
  const full = rules(40, {}, 3000)
  expect(played(walkPlan(plan, full), 'ult')).toMatchObject([
    { stunned: false },
  ])
  expect(
    played(walkPlan({ ...plan, saved: ['Lucy.ult'] }, full), 'ult')
  ).toMatchObject([{ stunned: true }])
})

it('keeps a reserve for costs that are as high as the cap', () => {
  const plan = {
    normal: [visit('Lucy', ['ult']), visit('Soldier11', ['basic'])],
    stunned: [],
  }
  const firstUlt = (reserve: number) => {
    const filling = rules(0, { reserve }, 2000)
    filling.base.resources = filling.base.resources!.map((r) => ({
      ...r,
      perSecond: 300,
    }))
    return played(walkPlan(plan, filling), 'ult')[0].atMs
  }
  expect(firstUlt(0)).toBeGreaterThanOrEqual(3334)
  // Another 600 Decibels take two seconds.
  expect(firstUlt(0.2) - firstUlt(0)).toBeGreaterThanOrEqual(1500)
  // What the squad starts with is certain.
  const full = rules(0, { reserve: 0.2 }, 3000)
  expect(played(walkPlan(plan, full), 'ult')[0].atMs).toBe(0)
})

it('plays an action only while its state lasts, and with what it needs', () => {
  const plan = {
    normal: [visit('Lucy', ['basic']), visit('Lucy', ['ult'])],
    stunned: [],
  }
  const basics = (extra: Partial<WalkRules>, initial = 3000) =>
    played(walkPlan(plan, rules(0, extra, initial)), 'basic').map((v) => v.atMs)
  const state = { after: 'Lucy.ult', ms: 3000 }
  const during = { 'Lucy.basic': state }
  expect(basics({ during })).toEqual([1000, 2000, 3000])
  expect(basics({ during }, 0)).toEqual([])
  // Its own action spends the last of something.
  const least = { decibels: 1 }
  expect(basics({ during: { 'Lucy.basic': { ...state, least } } })).toEqual([
    1000,
  ])
  const needs = { 'Lucy.basic': { decibels: 3000 } }
  expect(basics({ needs }, 3000)).toEqual([0])
  expect(basics({ needs }, 2999)).toEqual([])
})

it('limits uses per minute', () => {
  const plan = {
    normal: [visit('Lucy', ['ult']), visit('Soldier11', ['basic'])],
    stunned: [],
  }
  const limited = rules(0, { perMinute: { 'Soldier11.basic': 3 } })
  expect(played(walkPlan(plan, limited), 'basic')).toHaveLength(3)
})

it('lets a kit open an Ultimate or a Chain Attack, and pays for it', () => {
  const plan = {
    normal: [visit('Norma', ['basic']), visit('Lucy', ['chain'])],
    stunned: [visit('Norma', ['basic']), visit('Lucy', ['ult'])],
  }
  const opening = {
    actions: ['basic'],
    resource: 'charge',
    needs: 2,
    costs: 2,
  }
  const charge = {
    owner: 'Norma' as CharacterKey,
    key: 'charge',
    initial: 3,
    cap: 3,
  }
  const withCharge = (daze: number, gives: 'chain' | 'ult') => {
    const normal = rules(daze, { openings: { Norma: [{ ...opening, gives }] } })
    normal.base.resources = [...normal.base.resources!, charge]
    return walkPlan(plan, normal)
  }
  const chain = withCharge(0, 'chain')
  expect(played(chain, 'chain')).toHaveLength(1)
  expect(chain.steps).toContainEqual(
    expect.objectContaining({ action: 'Norma.basic', costs: { charge: 2 } })
  )
  const ult = withCharge(40, 'ult')
  expect(played(ult, 'chain')).toEqual([])
  expect(ult.steps).toContainEqual({ action: 'Lucy.ult', costs: {} })
})

it('keeps the clock of the exact replay', () => {
  const plan = {
    normal: [
      visit('Soldier11', ['basic', 'basic'], [700]),
      visit('Lucy', ['ult']),
      visit('Norma', ['defensiveAssist', 'assistFollowUp']),
    ],
    stunned: [visit('Norma', ['chain', 'basic'], [400])],
  }
  const walkRules = rules(30, {}, 3000)
  walkRules.base.actions = {
    ...actions,
    'Lucy.ult': action('Lucy', 'ult', {
      costs: { decibels: 3000 },
      durationMs: 3000,
      swapMs: 200,
    }),
  }
  const walk = walkPlan(plan, walkRules)
  const { trial } = compileRotation({
    ...walkRules.base,
    active: walk.active,
    steps: walk.steps,
  })
  const starts = trial.events.flatMap((e) =>
    e.type === 'action' ? [e.atMs] : []
  )
  for (const { atMs } of walk.visits) expect(starts).toContain(atMs)
})

it('adds the Embermark that an Ultimate leaves', () => {
  const wish = damageRef('Sunbringer', 'UltimateThisWishShallReshapeTheWorld_0')
  const ult: RotationAction = {
    ...action('Norma', 'ult'),
    actor: 'Sunbringer',
    events: [{ type: 'hit', atMs: 100, owner: 'Sunbringer', formula: wish }],
  }
  const plan = {
    normal: [{ key: 'Sunbringer' as const, actions: ['ult'], afterMs: [] }],
    stunned: [],
  }
  const damage = (anomalies?: WalkRules['anomalies']) => {
    const once = rules(0, { perMinute: { ult: 1 }, anomalies })
    once.base.actions = { ult }
    return walkPlan(plan, once).damage
  }
  const squad = {
    mindscapes: new Map([['Sunbringer' as const, 0]]),
    lasts: () => 10000,
    deals: () => true,
    reactions: [],
  }
  expect(damage(squad) / damage()).toBeCloseTo(1.6)
})

it('counts hits that only a part of the uses has', () => {
  const plan = {
    normal: [visit('Soldier11', ['basic'])],
    stunned: [visit('Lucy', ['chain'])],
  }
  const firstChain = (chance: number) => {
    const partly = action('Soldier11', 'basic')
    const base = rules(40).base
    const events = partly.events.map((event) => ({ ...event, chance }))
    const walk = walkPlan(plan, {
      ...rules(40),
      base: {
        ...base,
        actions: { ...actions, 'Soldier11.basic': { ...partly, events } },
      },
    })
    return played(walk, 'chain')[0].atMs
  }
  // Three hits Stun: those of uses 1 to 3, or of 1, 3 and 5.
  expect(firstChain(0.5) - firstChain(1)).toBe(2000)
})

it('gives the last attack of a row what only that one has', () => {
  const partly = action('Soldier11', 'basic')
  const events = partly.events.map((event) => ({
    ...event,
    chance: [1, 0, 0, 1] as const,
  }))
  const base = rules(0).base
  const damage = (names: string[]) =>
    walkPlan(
      { normal: [visit('Soldier11', names)], stunned: [] },
      {
        ...rules(0),
        base: {
          ...base,
          durationMs: names.length * 1000,
          actions: { ...actions, 'Soldier11.basic': { ...partly, events } },
        },
      }
    ).damage
  const once = damage(['basic'])
  expect(once).toBeGreaterThan(0)
  expect(damage(['basic', 'basic', 'basic'])).toBe(once)
})

it('plays an action to its end if the next one is not possible', () => {
  // The recorded parry came at the same time as the Ultimate.
  const cut = visit('Lucy', ['ult', 'defensiveAssist'], [0])
  const plan = { normal: [cut, visit('Norma', ['ult'])], stunned: [] }
  const full = rules(0, {}, 3000)
  const late = { ...actions['Lucy.ult'].events[0], atMs: 600 }
  full.base.actions = {
    ...actions,
    'Lucy.ult': action('Lucy', 'ult', {
      costs: { decibels: 3000 },
      events: [
        ...actions['Lucy.ult'].events,
        { ...late, whileActing: true },
      ] as RotationAction['events'],
    }),
  }
  const walk = walkPlan(plan, full)
  expect(played(walk, 'ult').map((v) => [v.key, v.atMs])).toEqual([
    ['Lucy', 0],
    ['Norma', 1000],
  ])
  // The estimate has every hit, and the replay has the same times.
  expect(walk.damage).toBe(30)
  const { trial } = compileRotation({ ...full.base, ...walk, events: [] })
  expect(
    trial.events.flatMap((e) => (e.type === 'action' ? [e.atMs] : []))
  ).toEqual([0, 1000])
  expect(trial.events.filter((e) => e.type === 'hit')).toHaveLength(3)
})

it('keeps an early switch and a longer wait if the next action is not possible', () => {
  const swapAt = (afterMs: number, swapMs?: number) => {
    const full = rules(0, {}, 3000)
    const ult = action('Lucy', 'ult', {
      costs: { decibels: 3000 },
      ...(swapMs !== undefined && { swapMs }),
    })
    full.base.actions = { ...actions, 'Lucy.ult': ult }
    const cut = visit('Lucy', ['ult', 'defensiveAssist'], [afterMs])
    const plan = { normal: [cut, visit('Norma', ['ult'])], stunned: [] }
    return played(walkPlan(plan, full), 'ult')[1].atMs
  }
  expect(swapAt(0, 400)).toBe(400)
  expect(swapAt(1500)).toBe(1500)
})
