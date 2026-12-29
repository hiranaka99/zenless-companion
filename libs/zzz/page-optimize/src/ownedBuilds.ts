import {
  allDiscSlotKeys,
  type CharacterKey,
  type DiscSlotKey,
  isWengineKey,
} from '@zenless-companion/zzz/consts'
import {
  getMainCharacterKey,
  getSecondStat,
  type ICachedDisc,
  type ICachedWengine,
  type OptimizationGoal,
  type ZzzDatabase,
} from '@zenless-companion/zzz/db'
import {
  type AgentCalculation,
  type AgentSetup,
  calculateSetup,
  loadCalculatorSheets,
  readAgentSetup,
  type SquadMember,
  targetFrames,
} from '@zenless-companion/zzz/formula-ui'
import {
  type BuildSolverArgs,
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
export async function prepareGoalSearch(
  db: ZzzDatabase,
  { agent, team, filters }: OptimizationGoal,
  signal: AbortSignal,
  setup = readAgentSetup(db, getMainCharacterKey(team), team),
  // A plan can raise a copy into (or out of) the saved level range.
  inventory = db.wengines.values
) {
  signal.throwIfAborted()
  if (!setup?.savedHits.length || setup.savedHits.length !== team.frames.length)
    return
  const keepsGear = [
    ...setup.squad.members,
    ...db.chars.keys.filter((key) => db.charMeta.get(key).keepGear),
  ]
  const discs = db.discs.values
  await loadCalculatorSheets(setup)
  signal.throwIfAborted()
  return prepareDiscSearch(
    { agent, filters, fight: setup, keepsGear },
    calculateSetup(setup),
    discs,
    inventory
  )
}

/** Reuse the equipped calculation, including a watched Agent’s recommended Target. */
export function prepareDiscSearch(
  {
    agent,
    filters,
    fight,
    keepsGear,
  }: Pick<OptimizationGoal, 'agent' | 'filters'> & {
    fight: AgentSetup
    keepsGear: readonly CharacterKey[]
  },
  { calc, target, value }: AgentCalculation,
  discs: readonly ICachedDisc[],
  engines: readonly ICachedWengine[]
) {
  const owner = fight.agent.character.key
  const setup =
    target.recommended && !fight.savedHits.length
      ? { ...fight, savedHits: target.list }
      : fight
  if (
    !fight.squad.members.includes(agent) ||
    fight.teammates.length + 1 !== fight.squad.members.length ||
    value === undefined ||
    !Number.isFinite(value) ||
    (target.recommended && fight.savedHits.length) ||
    target.hits.length !== setup.savedHits.length ||
    target.hits.some((hit) => !hit.available)
  )
    return
  const { wengines: eligible, discsBySlot } = getEligibleEquipment(
    agent,
    keepsGear,
    filters,
    discs,
    engines
  )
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
  const args: BuildSolverArgs = {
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
  return { setup, target, value, keepsGear, filters, args }
}

export type GoalSearch = NonNullable<
  Awaited<ReturnType<typeof prepareGoalSearch>>
>

type DiscTrial = {
  slot: DiscSlotKey
  /** Eligible finished variants for this slot, each with a unique ID. */
  discs: ICachedDisc[]
}

/** Reuse the worker across a series of searches, including trials that
 * replace one slot with a list of finished discs. */
export async function withGoalSolver<T>(
  { setup, args }: GoalSearch,
  signal: AbortSignal,
  work: (search: (trial?: DiscTrial) => Promise<OwnedBuilds>) => Promise<T>
) {
  signal.throwIfAborted()
  const solver = createBuildSolver()
  signal.addEventListener('abort', solver.cancel)
  try {
    return await work(async (trial) => {
      signal.throwIfAborted()
      const request = trial
        ? {
            ...args,
            discsBySlot: { ...args.discsBySlot, [trial.slot]: trial.discs },
            numOfBuilds: 1,
          }
        : args
      const {
        characterKey: agent,
        discsBySlot,
        wengines,
        statFilters,
      } = request
      if (
        !wengines.length ||
        allDiscSlotKeys.some((slot) => !discsBySlot[slot].length)
      )
        return { builds: [] }
      let remaining = 0
      const found = await solver.findBuilds(request, (progress) => {
        remaining = progress.remaining
      })
      signal.throwIfAborted()
      // An early return cannot establish the best build or rule out a swap.
      if (remaining > 0) return { builds: [], partial: true }
      if (
        !trial &&
        !found.length &&
        statFilters.some((limit) => !limit.disabled)
      ) {
        const limits = await solver.checkLimits(request)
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
        const buildSetup: AgentSetup = {
          ...setup,
          agent: wear(setup.agent),
          teammates: setup.teammates.map(wear),
        }
        const result = calculateSetup(buildSetup)
        if (
          result.value !== undefined &&
          Number.isFinite(result.value) &&
          !result.target.recommended &&
          result.target.hits.length === setup.savedHits.length &&
          result.target.hits.every((hit) => hit.available)
        )
          builds.push({ ...build, value: result.value })
      }
      return { builds }
    })
  } finally {
    signal.removeEventListener('abort', solver.cancel)
    solver.cancel()
  }
}

export async function findOwnedBuilds(
  db: ZzzDatabase,
  goal: OptimizationGoal,
  signal: AbortSignal
): Promise<OwnedBuilds | undefined> {
  const prepared = await prepareGoalSearch(db, goal, signal)
  if (!prepared) return
  const result = await withGoalSolver(prepared, signal, (search) => search())
  const best = result.builds[0]
  return best
    ? { ...result, gap: Math.max(0, goal.minimum - best.value) }
    : result
}
