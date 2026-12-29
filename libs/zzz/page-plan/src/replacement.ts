import {
  allDiscSetKeys,
  allDiscSlotKeys,
  allDiscSubStatKeys,
  type DiscSubStatKey,
  discMaxLevel,
  discSlotToMainStatKeys,
  discSubstatRollData,
} from '@zenless-companion/zzz/consts'
import type {
  ICachedDisc,
  ICachedWengine,
  OptimizationGoal,
  ZzzDatabase,
} from '@zenless-companion/zzz/db'
import { tryChanges } from '@zenless-companion/zzz/formula-ui/upgrades'
import {
  type GoalSearch,
  type OwnedBuilds,
  prepareGoalSearch,
  withGoalSolver,
} from '@zenless-companion/zzz/page-optimize/goal-search'
import type { IDisc } from '@zenless-companion/zzz/schema'
import {
  combinableDiscs,
  forEachRoll,
  getEligibleEquipment,
  isBetter,
  remainingRolls,
  type SolvedBuild,
} from '@zenless-companion/zzz/solver'
import { planCost, planWengines } from './costs'
import { plannedInputs, projectPlan } from './planProjection'

export type ReplacementExample = {
  disc: IDisc
  /** Lines that benefited the saved Target in the one-roll screen. */
  useful: DiscSubStatKey[]
  companions: ICachedDisc[]
  wengine: ICachedWengine
  value: number
  gap: number
  /** Most rolls on any one line, including its initial roll. */
  peak: number
}

// Screen by the marginal value of one S-Rank roll on the geared member.
// Only the shortlist uses this approximation. Search scores the whole build.
async function rankStats({ setup, args }: GoalSearch, signal: AbortSignal) {
  const changes = allDiscSubStatKeys.map((key) => ({
    member: args.characterKey,
    build: { extraRolls: [key] },
  }))
  const ranked: { key: DiscSubStatKey; value: number }[] = []
  for await (const batch of tryChanges({ setup, changes }, signal))
    for (const { change, value } of batch)
      ranked.push({
        key: change.build!.extraRolls![0],
        value: value ?? Number.NEGATIVE_INFINITY,
      })
  signal.throwIfAborted()
  return ranked.sort((a, b) => b.value - a.value)
}

// ZZZ 3.4. Checked each set's six S-Rank item IDs against discIdMap.json.
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/FileCfg/EquipmentTemplateTb.json#L3-L6914
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/FileCfg/EquipmentRarityTemplateTb.json#L207-L297
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/FileCfg/RandPropertyLibraryTemplateTb.json#L303-L633
// Four starting lines, no main-stat duplicate. Enumerate raises with the
// existing roll model, without assuming odds or a missing-line order.
// https://www.prydwen.gg/zenless/guides/disk-drives-about
// https://www.prydwen.gg/zenless/guides/disk-drives-stats
function profiles(
  { args, keepsGear }: GoalSearch,
  { agent, filters }: OptimizationGoal,
  ranked: DiscSubStatKey[]
) {
  const candidates: ICachedDisc[] = []
  for (const slotKey of allDiscSlotKeys)
    for (const mainStatKey of discSlotToMainStatKeys[slotKey]) {
      const substats = ranked
        .filter((key) => key !== mainStatKey)
        .slice(0, discSubstatRollData.S.high)
        .map((key) => ({ key, upgrades: 1 }))
      for (const setKey of allDiscSetKeys)
        candidates.push({
          id: `example:${candidates.length}`,
          setKey,
          slotKey,
          mainStatKey,
          rarity: 'S',
          level: discMaxLevel.S,
          substats,
          location: '',
          lock: false,
          trash: false,
        })
    }
  const { discsBySlot } = getEligibleEquipment(
    agent,
    keepsGear,
    filters,
    candidates,
    []
  )
  const legal = combinableDiscs(args, Object.values(discsBySlot).flat())
  return candidates.filter((d) => legal.has(d.id))
}

function spreads(base: ICachedDisc) {
  const start = { ...base, level: 0 }
  const discs: ICachedDisc[] = []
  forEachRoll(start, remainingRolls(start), (finished) => {
    discs.push({ ...base, ...finished, id: `${base.id}:${discs.length}` })
  })
  return discs
}

const peak = (disc: IDisc) => Math.max(...disc.substats.map((s) => s.upgrades))

export type ReplacementResult = {
  reason:
    | 'equipped'
    | 'owned'
    | 'partial'
    | 'examples'
    | 'none'
    | 'blocked'
    | 'limits'
    | 'planned'
    | 'planBlocked'
  projected: boolean
  /** Completed set, slot and main-stat profiles, before stat limits. */
  profiles: number
  plannedBuild?: SolvedBuild
  baseline: number
  examples: ReplacementExample[]
}

export function projection(
  db: ZzzDatabase,
  goal: OptimizationGoal,
  { setup }: GoalSearch
) {
  const { plans } = db.plans.get()
  const plan = plans.find((p) => p.agent === goal.agent)
  if (!plan) return
  const wengine = planWengines(plans, db.wengines.values).get(goal.agent)
  if (
    (!plan.wengine || wengine?.location === goal.agent) &&
    !Object.values(planCost(plan, db.chars.get(goal.agent), wengine)).some(
      (n) => n > 0
    )
  )
    return
  const members = [setup.agent, ...setup.teammates]
  const geared = members.find((m) => m.character.key === goal.agent)!
  return plannedInputs(
    goal,
    geared,
    {
      squad: setup.squad,
      teammates: members.filter((m) => m !== geared),
    },
    { plan, wengine, materials: [] },
    db.chars.keys.filter((key) => db.charMeta.get(key).keepGear)
  )
}

export async function findReplacement(
  db: ZzzDatabase,
  goal: OptimizationGoal,
  signal: AbortSignal,
  completed?: OwnedBuilds,
  plannedOwned?: OwnedBuilds
): Promise<ReplacementResult | undefined> {
  const current = await prepareGoalSearch(db, goal, signal)
  if (!current) return
  const { minimum } = goal
  const result: ReplacementResult = {
    reason: 'equipped',
    baseline: current.value,
    examples: [],
    projected: false,
    profiles: 0,
  }
  if (current.value >= minimum) return result
  current.args.numOfBuilds = 1
  const plan = projection(db, goal, current)
  if (!plan) return compare(current, goal, signal, result, completed)
  const owned =
    completed ?? (await withGoalSolver(current, signal, (search) => search()))
  signal.throwIfAborted()
  if (owned.partial) return { ...result, reason: 'partial' }
  result.baseline = Math.max(
    current.value,
    owned.builds[0]?.value ?? current.value
  )
  if (result.baseline >= minimum) return { ...result, reason: 'owned' }
  if (!plan.inputs) return { ...result, reason: 'planBlocked' }
  const { inputs, projectedWengine } = plan
  const prepared = await prepareGoalSearch(
    db,
    goal,
    signal,
    { ...current.setup, ...inputs },
    projectedWengine ? [projectedWengine] : db.wengines.values
  )
  if (!prepared) return
  result.projected = true
  const projected = projectPlan(goal, inputs)
  if (!projected) return
  if (!projected.violations.length)
    result.baseline = Math.max(result.baseline, projected.value)
  if (projected.meets) return { ...result, reason: 'planned' }
  prepared.args.numOfBuilds = 1
  return compare(prepared, goal, signal, result, plannedOwned)
}

function compare(
  prepared: GoalSearch,
  goal: OptimizationGoal,
  signal: AbortSignal,
  comparison: ReplacementResult,
  completed?: OwnedBuilds
) {
  const { args } = prepared
  const { minimum } = goal
  const examples: ReplacementExample[] = []
  return withGoalSolver<ReplacementResult>(prepared, signal, async (search) => {
    const owned = completed ?? (await search())
    signal.throwIfAborted()
    if (owned.partial) return { ...comparison, reason: 'partial' }
    const bestOwned = owned.builds[0]
    const baseline = Math.max(
      comparison.baseline,
      bestOwned?.value ?? comparison.baseline
    )
    comparison.baseline = baseline
    if (comparison.projected && bestOwned?.value === baseline)
      comparison.plannedBuild = bestOwned
    if (baseline >= minimum)
      return {
        ...comparison,
        reason: comparison.projected ? 'planned' : 'owned',
      }
    const ranked = await rankStats(prepared, signal)
    const candidates = profiles(
      prepared,
      goal,
      ranked.map(({ key }) => key)
    )
    const useful = ranked
      .filter(({ value }) => isBetter(value, prepared.value))
      .map(({ key }) => key)
    if (!candidates.length) return { ...comparison, reason: 'blocked' }
    let eligible = false
    for (const slot of allDiscSlotKeys) {
      let discs = candidates.filter((d) => d.slotKey === slot).flatMap(spreads)
      let best: ReplacementExample | undefined
      // First try all spreads. After a success, require strictly fewer
      // rolls on the most concentrated line until no such success exists.
      while (discs.length) {
        const result = await search({ slot, discs })
        signal.throwIfAborted()
        if (result.partial) return { ...comparison, reason: 'partial' }
        const build = result.builds[0]
        if (!build || (best && build.value < goal.minimum)) break
        const { id, ...disc } = discs.find((d) => d.id === build.discIds[slot])!
        best = {
          disc,
          useful: useful.filter((key) =>
            disc.substats.some((s) => s.key === key)
          ),
          companions: allDiscSlotKeys
            .filter((s) => s !== slot)
            .map(
              (s) => args.discsBySlot[s].find((d) => d.id === build.discIds[s])!
            ),
          wengine: args.wengines.find((w) => w.id === build.wengineId)!,
          value: build.value,
          gap: Math.max(0, goal.minimum - build.value),
          peak: peak(disc),
        }
        if (best.gap) break
        discs = discs.filter((d) => peak(d) < peak(disc))
      }
      if (best) {
        eligible = true
        if (!best.gap || isBetter(best.value, baseline)) examples.push(best)
      }
    }
    examples.sort(
      (a, b) => a.gap - b.gap || a.peak - b.peak || b.value - a.value
    )
    return {
      ...comparison,
      profiles: candidates.length,
      examples,
      reason: examples.length
        ? 'examples'
        : !eligible && args.statFilters.some((s) => !s.disabled)
          ? 'limits'
          : 'none',
    }
  })
}
