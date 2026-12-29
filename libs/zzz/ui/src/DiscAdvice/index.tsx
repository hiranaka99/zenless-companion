import {
  useDataEntryBase,
  useDataManagerValues,
} from '@zenless-companion/common/database-ui'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { ICachedDisc, LockStrictness } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import {
  type DiscAdvice,
  type DiscComparison,
  getDiscAdvice,
  type SubstatAdvice,
} from '@zenless-companion/zzz/solver/disc-advice'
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

type Results = Partial<Record<CharacterKey, AgentComparisons>>
type Trials = Partial<Record<CharacterKey, SubstatAdvice>>
const AdviceContext = createContext<{
  comparisons: Results
  trials: Trials
  advise: (disc: ICachedDisc, preference?: LockStrictness) => DiscAdvice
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
  const { manual, strictness } = useDataEntryBase(database.discFarming)
  // An explicit game mark can change without altering a copy's stats.
  const { rows } = useDataEntryBase(database.discReviews)
  const [comparisons, setComparisons] = useState<Results>({})
  const reportComparison = useCallback(
    (agent: CharacterKey, result?: AgentComparisons) => {
      setComparisons((old) => ({ ...old, [agent]: result }))
    },
    []
  )
  const roster = useDataManagerValues(database.chars)
  const [results, setResults] = useState<Trials>({})
  const report = useCallback((agent: CharacterKey, result?: SubstatAdvice) => {
    setResults((old) => ({ ...old, [agent]: result }))
  }, [])
  const trials: Trials = {}
  const agents = new Set(manual)
  if (preview) agents.add(preview)
  const equipped = roster.filter(
    (char) =>
      agents.has(char.key) && Object.values(char.equippedDiscs).some(Boolean)
  )
  for (const agent of agents) trials[agent] = noDiscs
  for (const { key } of equipped) trials[key] = results[key] ?? working
  const comparing = useMemo(
    () =>
      roster
        .filter(
          (char) =>
            manual.includes(char.key) &&
            (char.equippedWengine ||
              Object.values(char.equippedDiscs).some(Boolean))
        )
        .map((char) => char.key),
    [manual, roster]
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
  const advise = (disc: ICachedDisc, preference = strictness) =>
    getDiscAdvice(
      disc,
      manual.map((agent) => ({
        comparison: comparison(agent, disc.id),
        agent,
        trial: trials[agent] ?? noDiscs,
      })),
      database.discReviews.liveFlags(disc.id)?.lock,
      preference
    )
  return (
    <AdviceContext.Provider value={{ trials, advise, comparisons }}>
      <Suspense fallback={null}>
        {rows.length > 0 && comparing.length > 0 && (
          <Comparisons agents={comparing} report={reportComparison} />
        )}
        {equipped.map(({ key }) => (
          <Trial key={key} agent={key} report={report} />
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
  return useAdviceContext().advise
}

export function useDiscComparisons(agent: CharacterKey) {
  return useAdviceContext().comparisons[agent]
}
