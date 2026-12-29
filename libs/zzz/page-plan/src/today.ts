import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { OptimizationGoal } from '@zenless-companion/zzz/db'
import type { FarmActions } from './AccountActions'
import { dennyId, type Material } from './costs'
import {
  type Drop,
  isBossMaterial,
  type StageKey,
  sourceOf,
  weeklyFights,
} from './farming'
import type { PlanView } from './usePlans'

export {
  type DiscStage,
  DiscStages,
  useDiscLocations,
} from '@zenless-companion/zzz/db-ui'
export { AccountActions, ActionContext } from './AccountActions'
export { EtherBatteryInput, useEtherBatteries } from './EtherBatteryInput'
export {
  batteryPerDay,
  remainingClaims,
  sourceOf,
  weeklyFights,
} from './farming'
export { materialIcon } from './materialIcon'
export { useMaterialName, useNumberFormat } from './names'
export { usePlans } from './usePlans'

export function unpricedMaterials(materials: readonly Material[]) {
  return materials.filter(
    ({ id, missing }) => missing && !isBossMaterial(id) && !sourceOf(id)
  )
}

/** Promote the recommended steps, then the rest of those goals' plans.
 * The step already owns part of the plan's allocation. Only move its deficit. */
export function dailyNeeds(
  views: PlanView[],
  goals: OptimizationGoal[],
  actions: FarmActions
) {
  const plans = new Map(
    views.map(({ plan, materials }) => [plan.agent, materials])
  )
  const steps = []
  const remaining = []
  for (const goal of goals) {
    const { agent } = goal
    const action = actions.get(goal)
    const materials = plans.get(agent)
    if (!materials || !action || !('missing' in action)) continue
    // Stock can update before the goal row replaces its previous suggestion.
    // Never move more than the plan still lacks.
    if (
      action.missing.some(
        ({ id, missing }) =>
          !materials.some((item) => item.id === id && item.missing >= missing)
      )
    )
      continue
    plans.delete(agent)
    steps.push({ agent, materials: action.missing })
    const first = new Map(
      action.missing.map(({ id, missing }) => [id, missing])
    )
    remaining.push({
      agent,
      materials: materials.map((item) => ({
        ...item,
        missing: item.missing - (first.get(item.id) ?? 0),
      })),
    })
  }
  return [
    ...steps,
    ...remaining,
    ...Array.from(plans, ([agent, materials]) => ({ agent, materials })),
  ]
}

export type Needed = { id: string; count: number }
export type FarmTask = {
  agents: CharacterKey[]
  /** What these Agents still lack, by the game's item ID, highest rank first. */
  needed: Needed[]
} & (
  | {
      stage: StageKey
      /** Full cost of the missing materials, assuming the lowest drops. */
      batteryNeeded: number
      /** The part that fits in today's budget, in whole runs. */
      batteryToday: number
    }
  /** Costs no Battery Charge. */
  | { stage: 'hunt'; fights: number }
)

// Within a plan: the levels of the Agent, those of the W-Engine, then skills.
// Dennies are last, as other stages and commissions give them too.
const stageOrder: StageKey[] = ['promotion', 'wengine', 'skill', 'expert']
function priority(id: string) {
  if (id === dennyId) return 9
  if (id === 'agentExp') return 0.5
  if (id === 'wengineExp') return 1.5
  const stage = sourceOf(id)?.drop.stage
  return stage ? stageOrder.indexOf(stage) : 8
}

const isHigher = (a: string, b: string) => (a > b ? -1 : 1)

function addNeeded(task: FarmTask, agent: CharacterKey, needed: Needed[]) {
  if (!task.agents.includes(agent)) task.agents.push(agent)
  for (const { id, count } of needed) {
    const same = task.needed.find((other) => other.id === id)
    if (same) same.count += count
    else task.needed.push({ id, count })
  }
  task.needed.sort((a, b) => isHigher(a.id, b.id))
}

/** What a plan lacks of each target, in the order to farm it. */
function missingTargets(materials: readonly Material[]) {
  const targets = new Map<
    string,
    { drop: Drop; amount: number; needed: Needed[] }
  >()
  const missing = materials
    .filter(({ missing }) => missing)
    .sort((a, b) => priority(a.id) - priority(b.id) || isHigher(a.id, b.id))
  for (const { id, missing: count } of missing) {
    const source = sourceOf(id)
    if (!source) continue
    const { target, drop, worth } = source
    const { amount, needed } = targets.get(target) ?? { amount: 0, needed: [] }
    targets.set(target, {
      drop,
      amount: amount + count * worth,
      needed: [...needed, { id, count }],
    })
  }
  return targets
}

/**
 * What to spend `battery` on. The first plan gets all it needs before the next
 * one, and each stage counts with its lowest drops. The `fights` that still
 * give a reward this week are at the end.
 */
export function farmToday(
  plans: readonly { agent: CharacterKey; materials: readonly Material[] }[],
  battery: number,
  fights = weeklyFights
): FarmTask[] {
  const farmed = new Map<
    string,
    { task: FarmTask & { batteryToday: number }; amount: number }
  >()
  const hunts = new Map<string, FarmTask & { fights: number }>()
  let batteryLeft = battery
  let fightsLeft = fights
  for (const { agent, materials } of plans) {
    for (const [target, { drop, ...lacks }] of missingTargets(materials)) {
      const { stage, cost } = drop
      const before = farmed.get(target)
      const amount = (before?.amount ?? 0) + lacks.amount
      const batteryNeeded = Math.ceil(amount / drop.amount.min) * cost
      const allocated = before?.task.batteryToday ?? 0
      const wanted = batteryNeeded - allocated
      const spend = Math.min(wanted, Math.floor(batteryLeft / cost) * cost)
      // What the Agents before leave over can be enough.
      // Include the rest of this Agent's need in the displayed total even
      // when the budget only pays for the recommended step.
      if (wanted && !spend && !before?.task.agents.includes(agent)) continue
      batteryLeft -= spend
      const task = {
        agents: before?.task.agents ?? [],
        needed: before?.task.needed ?? [],
        stage,
        batteryNeeded,
        batteryToday: allocated + spend,
      }
      addNeeded(task, agent, lacks.needed)
      farmed.set(target, { task, amount })
    }
    for (const { id, missing: count } of materials) {
      if (!count || !isBossMaterial(id) || !fightsLeft) continue
      const fights = Math.min(count, fightsLeft)
      fightsLeft -= fights
      const task = hunts.get(id) ?? {
        agents: [],
        needed: [],
        stage: 'hunt',
        fights: 0,
      }
      task.fights += fights
      addNeeded(task, agent, [{ id, count }])
      hunts.set(id, task)
    }
  }
  return [...[...farmed.values()].map(({ task }) => task), ...hunts.values()]
}
