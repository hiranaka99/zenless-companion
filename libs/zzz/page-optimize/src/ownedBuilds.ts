import { allDiscSlotKeys, isWengineKey } from '@zenless-companion/zzz/consts'
import {
  getMainCharacterKey,
  getSecondStat,
  type OptimizationGoal,
  type ZzzDatabase,
} from '@zenless-companion/zzz/db'
import {
  type AgentSetup,
  calculateSetup,
  loadCalculatorSheets,
  readAgentSetup,
  type SquadMember,
  targetFrames,
} from '@zenless-companion/zzz/formula-ui'
import {
  createBuildSolver,
  getEligibleEquipment,
  type LimitCheck,
  type SolvedBuild,
} from '@zenless-companion/zzz/solver'

export type OwnedBuilds = {
  builds: SolvedBuild[]
  partial?: true
  limits?: LimitCheck[]
  /** No gap can be measured without a legal build. */
  gap?: number
}

/** A read-only Search of the saved fight. An unavailable target returns undefined. */
export async function findOwnedBuilds(
  db: ZzzDatabase,
  { agent, team, minimum, filters }: OptimizationGoal,
  signal: AbortSignal
): Promise<OwnedBuilds | undefined> {
  signal.throwIfAborted()
  const owner = getMainCharacterKey(team)
  const setup = readAgentSetup(db, owner, team)
  if (
    !setup?.squad.members.includes(agent) ||
    setup.teammates.length + 1 !== setup.squad.members.length ||
    !setup.savedHits.length ||
    setup.savedHits.length !== team.frames.length
  )
    return
  const keepsGear = [
    ...setup.squad.members,
    ...db.chars.keys.filter((key) => db.charMeta.get(key).keepGear),
  ]
  const { wengines: eligible, discsBySlot } = getEligibleEquipment(
    agent,
    keepsGear,
    filters,
    db.discs.values,
    db.wengines.values
  )
  await loadCalculatorSheets(setup)
  signal.throwIfAborted()
  const { calc, target, value } = calculateSetup(setup)
  if (
    !Number.isFinite(value) ||
    target.recommended ||
    target.hits.length !== setup.savedHits.length ||
    target.hits.some((hit) => !hit.available)
  )
    return
  // Optimize may score a partial total. Goals require every saved hit, so
  // exclude incompatible engines before they can take a place in the top N.
  const required =
    owner === agent &&
    setup.savedHits.find(({ ref }) => isWengineKey(ref.sheet))
  const wengines = required
    ? eligible.filter(({ key }) => key === required.ref.sheet)
    : eligible
  const frames = targetFrames(target, wengines, agent)
  if (!frames || frames.length !== target.hits.length) return
  if (
    !wengines.length ||
    allDiscSlotKeys.some((slot) => !discsBySlot[slot].length)
  )
    return { builds: [] }

  const solver = createBuildSolver()
  signal.addEventListener('abort', solver.cancel)
  try {
    const args = {
      characterKey: agent,
      calc,
      target: frames,
      secondStat: owner !== agent ? getSecondStat(filters) : undefined,
      statFilters: filters.statFilters,
      setFilter2: filters.setFilter2,
      setFilter4: filters.setFilter4,
      allowRainbow: filters.allowRainbow,
      wengines,
      discsBySlot,
      numWorkers: 1,
      numOfBuilds: filters.maxBuildsToShow,
    }
    let remaining = 0
    const found = await solver.findBuilds(args, (progress) => {
      remaining = progress.remaining
    })
    signal.throwIfAborted()
    // An early return cannot establish the best build or rule out a swap.
    if (remaining > 0) return { builds: [], partial: true }
    if (!found.length && filters.statFilters.some((limit) => !limit.disabled)) {
      const limits = await solver.checkLimits(args)
      signal.throwIfAborted()
      return { builds: [], limits }
    }
    // Sum in the same order as equipped progress, even at exact equality.
    const builds: SolvedBuild[] = []
    for (const build of found) {
      const wear = (member: SquadMember) =>
        member.character.key !== agent
          ? member
          : {
              ...member,
              wengine: wengines.find((w) => w.id === build.wengineId),
              discs: allDiscSlotKeys.map(
                (slot) =>
                  discsBySlot[slot].find((d) => d.id === build.discIds[slot])!
              ),
            }
      const trial: AgentSetup = {
        ...setup,
        agent: wear(setup.agent),
        teammates: setup.teammates.map(wear),
      }
      const result = calculateSetup(trial)
      if (
        result.value !== undefined &&
        Number.isFinite(result.value) &&
        !result.target.recommended &&
        result.target.hits.length === setup.savedHits.length &&
        result.target.hits.every((hit) => hit.available)
      )
        builds.push({ ...build, value: result.value })
    }
    return {
      builds,
      gap: builds.length ? Math.max(0, minimum - builds[0].value) : undefined,
    }
  } finally {
    signal.removeEventListener('abort', solver.cancel)
    solver.cancel()
  }
}
