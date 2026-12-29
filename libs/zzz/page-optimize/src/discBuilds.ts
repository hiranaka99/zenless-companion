import { objKeyMap } from '@zenless-companion/common/util'
import { allDiscSlotKeys } from '@zenless-companion/zzz/consts'
import type {
  ICachedDisc,
  ICachedWengine,
  OptimizationGoal,
  ZzzDatabase,
} from '@zenless-companion/zzz/db'
import {
  combinableDiscs,
  createGoalDiscScorer,
  findGoalUpgrades,
  forEachRoll,
  type GoalUpgrade,
  getUpgradeDiscs,
  isMaxLevel,
  remainingRolls,
  type SolvedBuild,
  type UpgradeSetup,
} from '@zenless-companion/zzz/solver'
import {
  type GoalSearch,
  type OwnedBuilds,
  prepareGoalSearch,
  withGoalSolver,
} from './ownedBuilds'

export type DiscBuild = { build: SolvedBuild; upgrade: GoalUpgrade }

// A single swap can lose a set bonus. Reserve room for that case, and
// compare upper bounds so missing substat odds don't disqualify a copy.
function shortlist(fixed: GoalUpgrade[], equipped: UpgradeSetup['equipped']) {
  const best = (u: GoalUpgrade) => (u.kind === 'exact' ? u.value : u.best)
  const ranked = [...fixed].sort((a, b) => best(b) - best(a))
  const worn = Object.values(equipped)
  const broken = ranked.find(({ blocked, disc, equipped: old }) => {
    if (blocked === 'sets') return true
    if (!old || old.setKey === disc.setKey) return false
    // Rainbow permits losing a two- or four-piece bonus (see solver/filters).
    const count = worn.filter((d) => d?.setKey === old.setKey).length
    return count === 2 || count === 4
  })
  return broken
    ? [broken, ...ranked.filter((u) => u !== broken).slice(0, 3)]
    : ranked.slice(0, 4)
}

export async function findDiscBuilds(
  db: ZzzDatabase,
  goal: OptimizationGoal,
  signal: AbortSignal,
  projection?: { prepared: GoalSearch; engine?: ICachedWengine }
) {
  const prepared =
    projection?.prepared ?? (await prepareGoalSearch(db, goal, signal))
  if (!prepared) return
  const { agent, filters } = goal
  const { target, keepsGear, args, value } = prepared
  const character = db.chars.get(agent)!
  const setup: UpgradeSetup = {
    characterKey: agent,
    calc: args.calc,
    target: args.target,
    equipped: objKeyMap(allDiscSlotKeys, (slot) =>
      db.discs.get(character.equippedDiscs[slot])
    ),
    wengine: projection?.engine ?? db.wengines.get(character.equippedWengine),
  }
  const discs = getUpgradeDiscs(
    agent,
    keepsGear,
    filters,
    db.discs.values
  ).filter((disc) => !isMaxLevel(disc))
  const fixed: GoalUpgrade[] = []
  for await (const batch of findGoalUpgrades(setup, discs, goal, signal))
    fixed.push(...batch)
  signal.throwIfAborted()
  const companions: DiscBuild[] = []
  const tested: string[] = []
  const eligible = combinableDiscs(args, discs)
  const candidates = shortlist(
    fixed.filter(({ disc }) => eligible.has(disc.id)),
    setup.equipped
  )
  // An existing combination at planned levels can remove the need for
  // any rolls. Use this same worker and baseline for the replacement check.
  let plannedOwned: OwnedBuilds | undefined
  const partial = await withGoalSolver(prepared, signal, async (search) => {
    if (projection) {
      plannedOwned = await search()
      if (plannedOwned.partial) return true
    }
    for (const { disc } of candidates) {
      signal.throwIfAborted()
      const slot = disc.slotKey
      const result = await search({ slot, discs: finishedVariants(disc) })
      signal.throwIfAborted()
      if (result.partial) return true
      const best = result.builds[0]
      tested.push(disc.id)
      if (!best) continue
      const build = { ...best, discIds: { ...best.discIds, [slot]: disc.id } }
      const score = createGoalDiscScorer(
        companionSetup(prepared, build, disc, setup.equipped[slot]),
        goal,
        value
      )
      companions.push({ build, upgrade: score(disc) })
    }
    return false
  })
  return { target, fixed, companions, tested, partial, plannedOwned }
}

// Give each roll a distinct worker ID. Only variants of the selected copy compete.
export function finishedVariants(disc: ICachedDisc) {
  const variants: ICachedDisc[] = []
  forEachRoll(disc, remainingRolls(disc), (finished) => {
    variants.push({
      ...disc,
      ...finished,
      id: `trial:${disc.id}:${variants.length}`,
    })
  })
  return variants
}

/** Use the companions of the winning roll for the entire distribution. */
export function companionSetup(
  { args }: GoalSearch,
  build: SolvedBuild,
  disc: ICachedDisc,
  equipped?: ICachedDisc
): UpgradeSetup {
  return {
    characterKey: args.characterKey,
    calc: args.calc,
    target: args.target,
    equipped: objKeyMap(allDiscSlotKeys, (key) =>
      key === disc.slotKey
        ? equipped
        : args.discsBySlot[key].find((d) => d.id === build.discIds[key])
    ),
    wengine: args.wengines.find((w) => w.id === build.wengineId),
  }
}
