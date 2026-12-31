import {
  type CharacterKey,
  isCharacterKey,
} from '@zenless-companion/zzz/consts'
import type { DamageType } from '../data/util'
import recordedAgents from './actions/recordedAgents_gen.json'
import { damageRef } from './damageRef'
import { decibelsForTeammates } from './enemy'
import { kitResources } from './kitResources'
import type { CombatResource } from './replay'
import type {
  BackgroundEvent,
  Chance,
  Rotation,
  RotationAction,
  RotationStep,
  Timing,
} from './rotation'

const resourceKeys = ['energy', 'adrenaline', 'sharpness', 'decibels'] as const
type ResourceKey = (typeof resourceKeys)[number]
/** Not a resource of a single kit */
export const isResourceKey = (key: string) =>
  (resourceKeys as readonly string[]).includes(key)

/** One hit of a recorded action, with what it gives its Agent */
export type RecordedHit = {
  atMs: Timing
  /** Doesn't land if the action ends first */
  whileActing?: true
  /**
   * Doesn't land if the Agent's next action comes first, even after a switch.
   * Only a replay of recorded presses knows that, others go by `chance`.
   */
  untilNext?: true
  /** The part of the uses that have it, if not all */
  chance?: Chance
} & RecordedDamage

type RecordedDamage = {
  /** Formula row of the Agent */
  formula: string
  share: number
  /** The parts of the row's Daze and Anomaly Buildup, if not the same */
  dazeShare?: number
  buildupShare?: number
  heavy?: true
} & Partial<Record<ResourceKey, number>>

/**
 * Hits that no button press explains, for example those of a turret. They depend
 * on more than the time, so this average fits some fights better than others.
 */
export type RecordedBackground = {
  stunned: boolean
  everyMs: number
  /** The lowest and highest rate of a fight, as a factor of the average */
  fights?: { min: number; max: number }
} & RecordedDamage

/** How an action played out in recorded fights */
export type RecordedAction = {
  name: string
  durationMs: Timing
  swapMs?: Timing
  costs?: Partial<Record<ResourceKey, number>>
  /** The cost varies. `costs` has the usual one, if there is any */
  unknownCosts?: true
  /**
   * Time from switching in, or from the last action, if a visit starts with it.
   * For example to charge it. Without one, it starts at once.
   */
  leadMs?: number
  /** A Chain Attack that needs no switch */
  inPlace?: true
  hits: RecordedHit[]
  /** Recorded uses */
  casts: number
  /** Most uses in any minute of one recorded fight */
  perMinute: number
  /**
   * The part of the uses that dealt what this definition says for their length.
   * It is low for actions with several versions that share a name.
   */
  steady: number
  /** Positions in `runs` of the Agent */
  runs: number[]
}

/** What a player did between switching to an Agent and switching away */
export type RecordedVisit = {
  /** Names in `actions` */
  actions: string[]
  /** Time from the start of each action to the next one */
  afterMs?: number[]
  /** How often players did exactly this */
  uses: number
}

/** Written by record-actions.mjs. Read libs/zzz/docs/agent-actions.md first */
export type AgentActions = {
  /** Recorded fights on analytics.moe */
  runs: string[]
  actions: Record<string, RecordedAction>
  background: RecordedBackground[]
  /** Usual ones first */
  visits: RecordedVisit[]
}

/** The actions of an Agent as learned, for every Mindscape */
export type LearnedActions = AgentActions & {
  /** What replaces the above from a Mindscape on that changes its hits */
  upgraded?: {
    mindscape: number
    actions: Record<string, RecordedAction>
    background?: RecordedBackground[]
  }
}

/** What an Agent with this Mindscape does */
export function atMindscape(
  { upgraded, ...recorded }: LearnedActions,
  mindscape: number
): AgentActions {
  if (!upgraded || mindscape < upgraded.mindscape) return recorded
  return {
    ...recorded,
    actions: { ...recorded.actions, ...upgraded.actions },
    background: upgraded.background ?? recorded.background,
  }
}

/** The recorded actions of an Agent, or undefined if there are none yet */
export async function loadAgentActions(
  key: CharacterKey,
  mindscape: number
): Promise<AgentActions | undefined> {
  if (!(recordedAgents as string[]).includes(key)) return undefined
  const { default: actions } = await import(`./actions/${key}_gen.json`)
  return atMindscape(actions as LearnedActions, mindscape)
}

/** Longer names first, since one can start like another */
const kinds: readonly (readonly [string, DamageType])[] = [
  ['EXSpecialAttack', 'exSpecial'],
  ['SpecialAttack', 'special'],
  ['BasicAttack', 'basic'],
  ['DashAttack', 'dash'],
  ['DodgeCounter', 'dodgeCounter'],
  ['ChainAttack', 'chain'],
  ['Ultimate', 'ult'],
  ['QuickAssist', 'quickAssist'],
  ['DefensiveAssist', 'defensiveAssist'],
  ['EvasiveAssist', 'evasiveAssist'],
  ['CounterAssist', 'counterAssist'],
  ['AssistFollowUp', 'assistFollowUp'],
]
export const actionKind = (action: string) =>
  kinds.find(([prefix]) => action.startsWith(prefix))?.[1]

/**
 * What a member starts a recorded Deadly Assault with, and how it recovers.
 * 2 Adrenaline per second is `RpRecover` in the base stats. The base stats have
 * 1.5 Sharpness (`EpRecover`), but all recordings recover it as fast as 1.2
 * Energy.
 */
const starts: Record<ResourceKey, Omit<CombatResource, 'owner' | 'key'>> = {
  energy: { initial: 40, cap: 120, perSecond: 'enerRegen' },
  adrenaline: { initial: 120, cap: 120, perSecond: 2 },
  sharpness: { initial: 60, cap: 120, perSecond: 1.2 },
  decibels: { initial: 1000, cap: 3000 },
}

/**
 * Decibels for using an action, on top of those for its hits. In 135 recorded
 * fights the game listed the same amounts every time.
 */
const actionDecibels: Partial<Record<DamageType, number>> = {
  defensiveAssist: 215,
  evasiveAssist: 215,
  quickAssist: 20,
  chain: 10,
}

export type SquadRotationSpec = {
  /** The first member starts on the field */
  squad: readonly {
    key: CharacterKey
    /** Defaults to 0 */
    mindscape?: number
    actions?: AgentActions
  }[]
  /** Actions are named like `Soldier11.EXSpecialAttackFerventFire` */
  steps: readonly RotationStep[]
  /** For actions that nobody recorded. They replace recorded ones */
  extraActions?: Readonly<Record<string, RotationAction>>
  /**
   * `recorded` starts like a Deadly Assault and stops at an action that the
   * squad can't afford. `ignore` plays every step.
   */
  resources?: 'recorded' | 'ignore' | readonly CombatResource[]
  /** Whether to add the hits that no button press explains. Defaults to true */
  background?: boolean
} & Pick<Rotation, 'loops' | 'durationMs' | 'events'>

export type SquadRotation = {
  rotation: Rotation
  /** Actions whose recorded hits vary a lot, so one definition can't fit */
  unsteady: string[]
  /** Actions whose cost varies. The rotation subtracts the usual one, if any */
  unknownCosts: string[]
}

const steadyFrom = 0.8

/** A playable rotation from recorded actions */
export function squadRotation({
  squad,
  steps,
  extraActions = {},
  resources = 'recorded',
  background = true,
  ...rest
}: SquadRotationSpec): SquadRotation {
  const [first] = squad
  if (!first) throw new Error('Expected at least one member')
  const unsteady: string[] = []
  const unknownCosts: string[] = []
  const kits = new Map(squad.map((m) => [m.key, kitResources(m, squad)]))
  const used = [
    ...new Set(
      steps.flatMap((step) => ('action' in step ? [step.action] : []))
    ),
  ]
  const recorded = used.flatMap((id) => {
    if (Object.hasOwn(extraActions, id)) return []
    const [key, name] = id.split('.')
    const member = squad.find((m) => m.key === key)
    const known = member?.actions?.actions
    if (!isCharacterKey(key) || !known || !Object.hasOwn(known, name))
      throw new Error(`No recording of this action: ${id}`)
    const action = known[name]
    if (action.steady < steadyFrom) unsteady.push(id)
    const { costs, needs } = kits.get(key)!
    if (action.unknownCosts && !costs[name] && !needs[name])
      unknownCosts.push(id)
    return [{ id, key, name, action, runs: member!.actions!.runs }]
  })

  const streams = squad.flatMap(({ key, actions }) =>
    background
      ? (actions?.background ?? []).map((stream) => ({ key, stream }))
      : []
  )
  const uses = (key: CharacterKey, resource: ResourceKey) =>
    streams.some((s) => s.key === key && s.stream[resource]) ||
    recorded.some(
      (r) =>
        r.key === key &&
        (r.action.costs?.[resource] || r.action.hits.some((h) => h[resource]))
    ) ||
    Object.values(extraActions).some(
      ({ actor, costs }) => actor === key && costs?.[resource]
    )
  const tracked: readonly CombatResource[] =
    resources === 'ignore'
      ? []
      : resources !== 'recorded'
        ? resources
        : squad.flatMap(({ key }) => {
            const { resources: own, decibels } = kits.get(key)!
            return [
              ...resourceKeys
                .filter((resource) => uses(key, resource))
                .map((resource) => {
                  const { initial, cap, ...start } = starts[resource]
                  const more =
                    resource === 'decibels'
                      ? decibels
                      : { initial: 0, cap: 0, perSecond: 0 }
                  const perSecond =
                    start.perSecond ?? (more.perSecond || undefined)
                  return {
                    owner: key,
                    key: resource,
                    initial: Math.min(initial + more.initial, cap + more.cap),
                    cap: cap + more.cap,
                    // The base stats of Manato have no passive Adrenaline.
                    ...(perSecond !== undefined && {
                      perSecond:
                        key === 'Manato' && resource === 'adrenaline'
                          ? 0
                          : perSecond,
                    }),
                  }
                }),
              ...own.map((resource) => ({ owner: key, ...resource })),
            ]
          })
  const isTracked = (owner: CharacterKey, key: string) =>
    tracked.some((r) => r.owner === owner && r.key === key)

  const gain = (owner: CharacterKey, key: ResourceKey, amount: number) =>
    isTracked(owner, key)
      ? [
          {
            type: 'gain' as const,
            owner,
            key,
            amount,
            ...(key === 'decibels' && { teammates: decibelsForTeammates }),
          },
        ]
      : []
  const damage = (
    key: CharacterKey,
    { formula, share, dazeShare, buildupShare, heavy, ...rest }: RecordedDamage
  ): BackgroundEvent['event'][] => [
    {
      type: 'hit',
      owner: key,
      formula: damageRef(key, formula),
      share,
      ...(dazeShare !== undefined && { dazeShare }),
      ...(buildupShare !== undefined && { buildupShare }),
      ...(heavy && { heavy }),
    },
    ...resourceKeys.flatMap((resource) => {
      const amount = rest[resource]
      return amount ? gain(key, resource, amount) : []
    }),
  ]

  const actions = Object.fromEntries(
    recorded.map(
      ({ id, key, name, action, runs }): [string, RotationAction] => {
        const kind = actionKind(name)
        const kit = kits.get(key)!
        const costs = Object.fromEntries(
          Object.entries({ ...action.costs, ...kit.costs[name] }).filter(
            ([resource]) => isTracked(key, resource)
          )
        )
        const own: [string, number][] = [
          ...Object.entries(kit.gains[name] ?? {}),
          ['decibels', kind === 'ult' ? kit.forUltimate : 0],
        ]
        const spending = [...kits].flatMap(([owner, { spending }]) =>
          spending.flatMap(({ by, spent, resource, each }) =>
            by.includes(key) && costs[spent] && isTracked(owner, resource)
              ? [
                  {
                    type: 'gain' as const,
                    owner,
                    key: resource,
                    amount: costs[spent] * each,
                    atMs: 0,
                  },
                ]
              : []
          )
        )
        return [
          id,
          {
            actor: key,
            kind,
            durationMs: action.durationMs,
            ...(action.swapMs !== undefined && { swapMs: action.swapMs }),
            costs,
            events: [
              ...gain(key, 'decibels', (kind && actionDecibels[kind]) ?? 0)
                .filter(({ amount }) => amount)
                .map((event) => ({ ...event, atMs: 0 })),
              ...own.flatMap(([resource, amount]) =>
                amount && isTracked(key, resource)
                  ? [
                      {
                        type: 'gain' as const,
                        owner: key,
                        key: resource,
                        amount,
                        atMs: 0,
                      },
                    ]
                  : []
              ),
              ...spending,
              ...action.hits.flatMap(({ atMs, whileActing, chance, ...hit }) =>
                damage(key, hit).map((event) => ({
                  ...event,
                  atMs,
                  ...(whileActing && { whileActing }),
                  ...(chance !== undefined && { chance }),
                }))
              ),
            ],
            timing: 'measured',
            source: action.runs.map((i) => runs[i]).join(' '),
          },
        ]
      }
    )
  )
  return {
    rotation: {
      active: first.key,
      resources: tracked,
      actions: { ...actions, ...extraActions },
      steps,
      background: streams.flatMap(({ key, stream }) =>
        damage(key, stream).map((event) => ({
          event:
            event.type === 'hit'
              ? { ...event, automatic: true as const }
              : event,
          everyMs: stream.everyMs,
          stunned: stream.stunned,
        }))
      ),
      timeEffects: true,
      ...rest,
    },
    unsteady,
    unknownCosts,
  }
}
