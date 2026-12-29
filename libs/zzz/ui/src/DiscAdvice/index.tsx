import {
  useDataEntryBase,
  useDataManagerValues,
} from '@zenless-companion/common/database-ui'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { ICachedDisc } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import {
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

const Trial = lazy(() => import('./Trial.js'))

type Trials = Partial<Record<CharacterKey, SubstatAdvice>>
const TrialsContext = createContext<Trials>({})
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
  return (
    <TrialsContext.Provider value={trials}>
      <Suspense fallback={null}>
        {equipped.map(({ key }) => (
          <Trial key={key} agent={key} report={report} />
        ))}
      </Suspense>
      {children}
    </TrialsContext.Provider>
  )
}

export function useDiscTrials(agent: CharacterKey) {
  return useContext(TrialsContext)[agent] ?? noDiscs
}

/** Use once under DiscAdviceProvider for a list, including compact summaries. */
export function useDiscAdvice() {
  const { database } = useDatabaseContext()
  const { manual } = useDataEntryBase(database.discFarming)
  const trials = useContext(TrialsContext)
  const watches = manual.map((agent) => ({
    agent,
    trial: trials[agent] ?? noDiscs,
  }))
  return (disc: ICachedDisc) => getDiscAdvice(disc, watches)
}
