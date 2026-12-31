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
const kinds = ['basic', 'chain', 'ult', 'defensiveAssist', 'assistFollowUp']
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
