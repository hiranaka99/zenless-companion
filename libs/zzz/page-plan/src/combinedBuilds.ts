import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  type BuildEquipPlan,
  type Equipment,
  getMainCharacterKey,
  isDisc,
  type OptimizationGoal,
  planBuildEquip,
  teamCharacterKeys,
  type ZzzDatabase,
} from '@zenless-companion/zzz/db'
import { readAgentSetup } from '@zenless-companion/zzz/formula-ui'
import type { SolvedBuild } from '@zenless-companion/zzz/solver'
import { projectPlan } from './planProjection'

export type Results = Map<OptimizationGoal, SolvedBuild[]>
export const pieceKey = (piece: Equipment) =>
  (isDisc(piece) ? 'disc:' : 'engine:') + piece.id
export type PickedBuild = {
  goal: OptimizationGoal
  plan: BuildEquipPlan
  best: number
  value: number
}
type Blocked = Map<CharacterKey, 'unavailable' | 'limits'>

/** An individual Search already scored its own changes. If another squad
 * member changes too, apply all swaps in order on the database's staging
 * copy. This includes gear passed on to a third Agent by successive swaps. */
function scoreTogether(
  database: ZzzDatabase,
  chosen: PickedBuild[],
  blocked: Blocked
) {
  const changed = new Set<CharacterKey>()
  for (const { plan } of chosen) {
    if (plan.slots.length) changed.add(plan.agent)
    for (const { incoming } of plan.slots)
      if (incoming.location) changed.add(incoming.location)
  }
  const affected = chosen.filter(({ goal }) =>
    teamCharacterKeys(goal.team).some(
      (key) => key !== goal.agent && changed.has(key)
    )
  )
  if (!affected.length) return chosen
  const trial = database.cloneForEquipment()
  for (const { plan } of chosen) {
    for (const { incoming } of plan.slots) {
      const manager = isDisc(incoming) ? trial.discs : trial.wengines
      if (!manager.set(incoming.id, { location: plan.agent })) return
    }
  }
  const scores = new Map<OptimizationGoal, number>()
  for (const { goal } of affected) {
    const setup = readAgentSetup(
      trial,
      getMainCharacterKey(goal.team),
      goal.team
    )
    const score = setup && projectPlan(goal, setup)
    if (!score || score.violations.length) {
      blocked.set(goal.agent, score ? 'limits' : 'unavailable')
      return
    }
    scores.set(goal, score.value)
  }
  return chosen.map((pick) => ({
    ...pick,
    value: scores.get(pick.goal) ?? pick.value,
  }))
}

/** Try the individual Search results in priority order, backing up when a
 * later Agent has no compatible choice. Never compare unrelated target units. */
export function combinedBuilds(
  database: ZzzDatabase,
  goals: OptimizationGoal[],
  results: Results
) {
  const users = new Map<string, { piece: Equipment; agents: CharacterKey[] }>()
  const lists = goals.flatMap((goal) => {
    const builds = results.get(goal)
    if (!builds?.length) return []
    const options = builds.flatMap((build) => {
      const plan = planBuildEquip(database, goal.agent, build)
      return plan
        ? [{ goal, plan, best: builds[0].value, value: build.value }]
        : []
    })
    for (const piece of options[0]?.plan.items ?? []) {
      const key = pieceKey(piece)
      const entry = users.get(key) ?? { piece, agents: [] }
      entry.agents.push(goal.agent)
      users.set(key, entry)
    }
    return [
      { agent: goal.agent, options, ready: builds[0].value >= goal.minimum },
    ]
  })
  if (lists.length < 2) return
  const conflicts = [...users.values()].filter(
    ({ agents }) => agents.length > 1
  )
  // A below-minimum comparison cannot displace a ready recommendation.
  // Stable sorting preserves goal order within both groups.
  const ordered = [...lists].sort((a, b) => Number(b.ready) - Number(a.ready))
  const taken = new Set<string>()
  const chosen: PickedBuild[] = []
  const blocked: Blocked = new Map()
  // Limit both cheap copy checks and more expensive squad recalculations.
  let remaining = 10_000
  let trials = 32
  let partial = false
  function choose(index: number): PickedBuild[] | undefined {
    if (index === lists.length) {
      trials--
      return scoreTogether(database, chosen, blocked)
    }
    for (const option of ordered[index].options) {
      if (ordered[index].ready && option.value < option.goal.minimum) continue
      if (--remaining < 0 || !trials) {
        partial = true
        return
      }
      const keys = option.plan.items.map(pieceKey)
      if (keys.some((key) => taken.has(key))) continue
      for (const key of keys) taken.add(key)
      chosen.push(option)
      const found = choose(index + 1)
      if (found) return found
      chosen.pop()
      for (const key of keys) taken.delete(key)
    }
    return
  }
  const complete = choose(0)
  // A pair with no compatible assignment should not suppress independent
  // goals. Keep the highest-priority usable subset and recheck its squad.
  let selection = complete
  if (!complete) {
    const accepted: PickedBuild[] = []
    for (const { options } of ordered) {
      for (const option of options) {
        const keys = option.plan.items.map(pieceKey)
        if (keys.some((key) => taken.has(key))) continue
        const scored = scoreTogether(database, [...accepted, option], blocked)
        if (!scored) break
        accepted.push(option)
        for (const key of keys) taken.add(key)
        selection = scored
        break
      }
    }
  }
  selection?.sort((a, b) => goals.indexOf(a.goal) - goals.indexOf(b.goal))
  return {
    lists,
    conflicts,
    selection,
    incomplete: selection?.length !== lists.length,
    blocked,
    partial,
  }
}
