import {
  useDataEntryBase,
  useDataManagerValues,
} from '@zenless-companion/common/database-ui'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type {
  DiscFarmingEntry,
  ICachedDisc,
  LockStrictness,
} from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import {
  type DiscAdvice,
  type DiscComparison,
  getDiscAdvice,
  type SubstatAdvice,
  type WatchEvidence,
} from '@zenless-companion/zzz/solver/disc-advice'
import { getDiscGuide } from '@zenless-companion/zzz/stats/recommended-discs'
import {
  createContext,
  lazy,
  type ReactNode,
  Suspense,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react'

import type { AgentComparisons } from './Comparisons'

export type { AgentComparisons, DiscAdviceSetup } from './Comparisons'

const Comparisons = lazy(() =>
  import('./Comparisons.js').then(({ Comparisons }) => ({
    default: Comparisons,
  }))
)

const Trial = lazy(() =>
  import('./Trial.js').then(({ Trial }) => ({ default: Trial }))
)

type Combination = (
  disc: ICachedDisc,
  agent: CharacterKey
) => WatchEvidence['combination']
export const CombinationEvidence = createContext<Combination | undefined>(
  undefined
)
type Results = Partial<Record<CharacterKey, AgentComparisons>>
type Trials = Partial<Record<CharacterKey, SubstatAdvice>>
const AdviceContext = createContext<{
  watches: DiscFarmingEntry['watches']
  missing: ReadonlyMap<CharacterKey, CharacterKey>
  comparisons: Results
  trials: Trials
  advise: (
    disc: ICachedDisc,
    preference?: LockStrictness,
    combination?: Combination
  ) => DiscAdvice
} | null>(null)
const working: SubstatAdvice = {
  status: 'working',
  useful: [],
  recommended: false,
}
const noDiscs: SubstatAdvice = {
  status: 'noDiscs',
  useful: [],
  recommended: false,
}

export function DiscAdviceProvider({
  preview,
  children,
}: {
  preview?: CharacterKey
  children: ReactNode
}) {
  const { database } = useDatabaseContext()
  const preferences = useDataEntryBase(database.discFarming)
  const { goals } = useDataEntryBase(database.optimizationGoals)
  const watches = useMemo(
    () => database.discFarming.watches,
    [database, preferences, goals]
  )
  const watched = watches.agents
  const { strictness } = preferences
  // An explicit game mark can change without altering a copy's stats.
  const { rows } = useDataEntryBase(database.discReviews)
  const startingKeys = useMemo(
    () => new Map(rows.map((row) => [row.id, row.startingKeys])),
    [rows]
  )
  const [comparisons, setComparisons] = useState<Results>({})
  const reportComparison = useCallback(
    (agent: CharacterKey, result?: AgentComparisons) => {
      setComparisons((old) => ({ ...old, [agent]: result }))
    },
    []
  )
  const roster = useDataManagerValues(database.chars)
  const missing = useMemo(() => {
    const absent = new Map<CharacterKey, CharacterKey>()
    for (const [agent, goal] of watches.goals) {
      const member = goal.team.teammates.find(
        ({ characterKey }) => !database.chars.get(characterKey)
      )
      if (member) absent.set(agent, member.characterKey)
    }
    return absent
  }, [database, roster, watches])
  const [results, setResults] = useState<Trials>({})
  const report = useCallback((agent: CharacterKey, result?: SubstatAdvice) => {
    setResults((old) => ({ ...old, [agent]: result }))
  }, [])
  const trials: Trials = {}
  const agents = new Set(watched)
  if (preview) agents.add(preview)
  const equipped = roster.filter(
    (char) =>
      agents.has(char.key) &&
      !watches.guides[char.key]?.useful &&
      !missing.has(char.key) &&
      Object.values(char.equippedDiscs).some(Boolean)
  )
  for (const agent of agents) trials[agent] = noDiscs
  for (const { key } of equipped) trials[key] = results[key] ?? working
  const comparing = useMemo(
    () =>
      roster
        .filter(
          (char) =>
            watched.includes(char.key) &&
            !missing.has(char.key) &&
            (watches.goals.has(char.key) ||
              char.equippedWengine ||
              Object.values(char.equippedDiscs).some(Boolean))
        )
        .map((char) => char.key),
    [watched, watches, missing, roster]
  )
  function comparison(agent: CharacterKey, id: string): DiscComparison {
    const result = comparisons[agent]
    if (!result)
      return {
        status: comparing.includes(agent) ? 'working' : 'unavailable',
      }
    return (
      result.results.get(id) ?? {
        status: result.status === 'done' ? 'unavailable' : result.status,
      }
    )
  }
  const profiles = watched.map((agent) => ({
    agent,
    guide: getDiscGuide(agent, watches.guides[agent]),
    rules: preferences.rules,
    trial: trials[agent] ?? noDiscs,
  }))
  const advise = (
    disc: ICachedDisc,
    preference = strictness,
    combination?: Combination
  ) =>
    getDiscAdvice(
      disc,
      profiles.map((profile) => ({
        ...profile,
        comparison: comparison(profile.agent, disc.id),
        combination: combination?.(disc, profile.agent),
      })),
      database.discReviews.liveFlags(disc.id)?.lock,
      preference,
      startingKeys.get(disc.id)
    )
  return (
    <AdviceContext.Provider
      value={{
        watches,
        missing,
        trials,
        advise,
        comparisons,
      }}
    >
      <Suspense fallback={null}>
        {rows.length > 0 && comparing.length > 0 && (
          <Comparisons
            goals={watches.goals}
            agents={comparing}
            report={reportComparison}
          />
        )}
        {equipped.map(({ key }) => (
          <Trial
            key={key}
            agent={key}
            team={watches.goals.get(key)?.team}
            report={report}
          />
        ))}
      </Suspense>
      {children}
    </AdviceContext.Provider>
  )
}

function useAdviceContext() {
  const advice = useContext(AdviceContext)
  if (!advice) throw new Error('DiscAdviceProvider is missing')
  return advice
}

export function useDiscTrials(agent: CharacterKey) {
  return useAdviceContext().trials[agent] ?? noDiscs
}

/** Use once under DiscAdviceProvider for a list, including compact summaries. */
export function useDiscAdvice() {
  const { advise } = useAdviceContext()
  const combination = useContext(CombinationEvidence)
  return useCallback(
    (disc: ICachedDisc, preference?: LockStrictness) =>
      advise(disc, preference, combination),
    [advise, combination]
  )
}

export function useAllDiscComparisons() {
  return useAdviceContext().comparisons
}

export function useDiscComparisons(agent: CharacterKey) {
  return useAllDiscComparisons()[agent]
}

export function useDiscWatches() {
  const { watches, missing } = useAdviceContext()
  return { ...watches, missing }
}
