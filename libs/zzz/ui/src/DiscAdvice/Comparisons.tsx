import {
  useDataEntryBase,
  useDataManagerValues,
} from '@zenless-companion/common/database-ui'
import { notEmpty, objKeyMap } from '@zenless-companion/common/util'
import {
  allDiscSlotKeys,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
import {
  getMainCharacterKey,
  goalSetup,
  type ICachedDisc,
  type OptimizationGoal,
  type ZzzDatabase,
} from '@zenless-companion/zzz/db'
import {
  useDatabaseContext,
  useProtectedAgents,
} from '@zenless-companion/zzz/db-ui'
import { ValidatedTeams } from '@zenless-companion/zzz/db-ui/validated-teams'
import {
  type AgentCalculation,
  calculateSetup,
  loadCalculatorSheets,
  type ResolvedOptTarget,
  readAgentSetup,
  targetFrames,
} from '@zenless-companion/zzz/formula-ui'
import { useUnchanged } from '@zenless-companion/zzz/formula-ui/upgrades'
import {
  createDiscComparison,
  type DiscComparison,
} from '@zenless-companion/zzz/solver'
import { memo, useLayoutEffect, useMemo, useReducer } from 'react'

function readSetup(
  database: ZzzDatabase,
  agent: CharacterKey,
  protectedAgents: readonly CharacterKey[],
  goal?: OptimizationGoal
) {
  const character = database.chars.get(agent)
  const { team, filters } = goal ?? goalSetup(database, agent)
  const fight = readAgentSetup(database, getMainCharacterKey(team), team)
  if (!character || !fight) return
  return {
    key: agent,
    agent,
    team,
    filters,
    minimum: goal?.minimum,
    fight,
    keepsGear: [...fight.squad.members, ...protectedAgents],
    equipped: objKeyMap(allDiscSlotKeys, (slot) =>
      database.discs.get(character.equippedDiscs[slot])
    ),
    wengine: database.wengines.get(character.equippedWengine),
  }
}

export type DiscAdviceSetup = NonNullable<ReturnType<typeof readSetup>>
export type AgentComparisons = {
  setup: DiscAdviceSetup
  target?: ResolvedOptTarget
  calculation?: AgentCalculation
  /** Score another observation or an owned alternative against this same build. */
  compare?: ReturnType<typeof createDiscComparison>
  results: ReadonlyMap<string, DiscComparison>
  status: 'working' | 'failed' | 'partial' | 'unavailable' | 'done'
  retry: () => void
}

type Props = {
  agents: readonly CharacterKey[]
  goals: ReadonlyMap<CharacterKey, OptimizationGoal>
  report: (agent: CharacterKey, result?: AgentComparisons) => void
}

export const Comparisons = memo(function Comparisons(props: Props) {
  return (
    <ValidatedTeams>
      <Inputs {...props} />
    </ValidatedTeams>
  )
})

async function prepare(setup: DiscAdviceSetup, signal: AbortSignal) {
  const { fight, agent, equipped, wengine } = setup
  await loadCalculatorSheets(fight)
  signal.throwIfAborted()
  const calculation = calculateSetup(fight)
  const { calc, target, value } = calculation
  const frames = targetFrames(target, [], agent)
  if (!frames?.length || !Number.isFinite(value))
    return { status: 'unavailable' as const }
  // An unavailable hit must not silently lower the bar for a total.
  if (
    frames.length !== target.hits.length ||
    (fight.savedHits.length &&
      (target.recommended || frames.length !== fight.savedHits.length))
  )
    return { status: 'partial' as const }
  const compare = createDiscComparison(
    { characterKey: agent, equipped, wengine, calc, target: frames },
    setup
  )
  return { target, compare, calculation }
}

function Inputs({ agents, goals, report }: Props) {
  const { database } = useDatabaseContext()
  const { rows } = useDataEntryBase(database.discReviews)
  const chars = useDataManagerValues(database.chars)
  const teams = useDataManagerValues(database.teams)
  const filters = useDataManagerValues(database.optConfigs)
  const discs = useDataManagerValues(database.discs)
  const engines = useDataManagerValues(database.wengines)
  const protectedAgents = useProtectedAgents()
  const setups = useUnchanged(
    useMemo(
      () =>
        agents
          .map((agent) =>
            readSetup(database, agent, protectedAgents, goals.get(agent))
          )
          .filter(notEmpty),
      [
        database,
        agents,
        goals,
        protectedAgents,
        chars,
        teams,
        filters,
        discs,
        engines,
      ]
    )
  )
  const copies = useUnchanged(
    useMemo(() => {
      // Committed arrivals are newest first. Prioritize them over manual
      // selections and decisions without changing the order of the list.
      const priority = (row: (typeof rows)[number]) =>
        row.decision ? 2 : row.source === 'selected' ? 1 : 0
      return [...rows]
        .sort((a, b) => priority(a) - priority(b))
        .flatMap(({ id }) => {
          const disc = database.discs.get(id)
          return disc ? [{ key: id, disc }] : []
        })
    }, [database, rows, discs])
  )

  return setups.map((setup) => (
    <Check key={setup.agent} setup={setup} copies={copies} report={report} />
  ))
}

function Check({
  setup,
  copies,
  report,
}: {
  setup: DiscAdviceSetup
  copies: readonly { disc: ICachedDisc }[]
  report: Props['report']
}) {
  const agent = setup.agent
  const [attempt, retry] = useReducer((n) => n + 1, 0)
  // Stable setup and copy snapshots let unrelated inventory changes reuse both
  // compiled slots and finished results, including when a new drop jumps ahead.
  const cache = useMemo(
    (): {
      prepared?: Awaited<ReturnType<typeof prepare>>
      results: WeakMap<ICachedDisc, DiscComparison>
    } => ({ results: new WeakMap() }),
    [setup, attempt]
  )
  useLayoutEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const results = new Map<string, DiscComparison>()
    const pending: ICachedDisc[] = []
    for (const { disc } of copies) {
      const cached = cache.results.get(disc)
      if (cached) results.set(disc.id, cached)
      else pending.push(disc)
    }
    function publish(status: AgentComparisons['status']) {
      if (!signal.aborted)
        report(agent, {
          setup,
          target: cache.prepared?.target,
          calculation: cache.prepared?.calculation,
          compare: cache.prepared?.compare,
          results: new Map(results),
          status,
          retry,
        })
    }
    async function run() {
      try {
        const prepared = cache.prepared ?? (await prepare(setup, signal))
        if (signal.aborted) return
        cache.prepared = prepared
        if (!prepared.compare) return publish(prepared.status)
        let shownAt = 0
        for await (const batch of prepared.compare(pending, signal)) {
          if (signal.aborted) return
          for (const result of batch) {
            cache.results.set(result.disc, result)
            results.set(result.disc.id, result)
          }
          if (
            results.size < copies.length &&
            performance.now() - shownAt >= 100
          ) {
            publish('working')
            shownAt = performance.now()
          }
        }
        publish('done')
      } catch {
        publish('failed')
      }
    }
    publish('working')
    const timer = setTimeout(run)
    return () => {
      clearTimeout(timer)
      controller.abort()
      report(agent)
    }
  }, [agent, cache, copies, report, setup])
  return null
}
