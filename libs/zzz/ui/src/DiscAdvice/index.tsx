import {
  useDataEntryBase,
  useDataManagerValues,
} from '@zenless-companion/common/database-ui'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { ICachedDisc } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import {
  type DiscAdvice,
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
  useState,
} from 'react'

const Trial = lazy(() =>
  import('./Trial.js').then(({ Trial }) => ({ default: Trial }))
)

type Trials = Partial<Record<CharacterKey, SubstatAdvice>>
const AdviceContext = createContext<{
  trials: Trials
  advise: (disc: ICachedDisc) => DiscAdvice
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
  const { manual } = useDataEntryBase(database.discFarming)
  // An explicit game mark can change without altering a copy's stats.
  useDataEntryBase(database.discReviews)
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
  const watches = manual.map((agent) => ({
    agent,
    trial: trials[agent] ?? noDiscs,
  }))
  const advise = (disc: ICachedDisc) =>
    getDiscAdvice(disc, watches, database.discReviews.liveFlags(disc.id)?.lock)
  return (
    <AdviceContext.Provider value={{ trials, advise }}>
      <Suspense fallback={null}>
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
