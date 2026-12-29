import {
  useDataEntryBase,
  useDataManagerValues,
} from '@zenless-companion/common/database-ui'
import {
  allDiscSlotKeys,
  type CharacterKey,
  discMaxLevel,
} from '@zenless-companion/zzz/consts'
import {
  combinationLimits,
  type DiscReview,
  type ICachedDisc,
  type ZzzDatabase,
} from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import {
  CombinationEvidence,
  type DiscAdviceSetup,
  useAllDiscComparisons,
  useDiscAdvice,
  useDiscComparisons,
  useDiscWatches,
} from '@zenless-companion/zzz/ui/disc-advice'
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { queueGoalWork } from './goalQueue'
import type { GoalSearch } from './ownedBuilds'
import type { PinnedResult } from './pinnedBuild'

type Result =
  | PinnedResult
  | {
      status:
        | 'queued'
        | 'paused'
        | 'running'
        | 'failed'
        | 'canceled'
        | 'unavailable'
    }
type Check = { result: Result; toggle: () => void }
type Candidate = { agent: CharacterKey; disc: ICachedDisc; copy: string }
type Cache = WeakMap<DiscAdviceSetup, GoalSearch>
const keyOf = (disc: ICachedDisc, agent: CharacterKey) => `${agent}/${disc.id}`
const Checks = createContext<{
  results: Map<string, Check>
  request: (key: string) => void
} | null>(null)

export function useCombination(
  row: DiscReview,
  disc: ICachedDisc,
  agent: CharacterKey
) {
  const { database } = useDatabaseContext()
  const { results, request } = useContext(Checks)!
  return (
    results.get(keyOf(disc, agent)) ?? {
      result: { status: 'skipped' as const },
      toggle: () => request(`${agent}/${database.discReviews.copyKey(row)}`),
    }
  )
}

// Keep completed manual checks across routes, without keeping any workers
// or callbacks alive. Inventory snapshots change even on identical ID reuse.
type Completed = { setup: string; result: PinnedResult }
type History = Map<string, Completed>
const histories = new WeakMap<
  ZzzDatabase,
  {
    discs: ZzzDatabase['discs']['values']
    engines: ZzzDatabase['wengines']['values']
    checks: History
  }
>()

function manualChecks(database: ZzzDatabase) {
  const discs = database.discs.values
  const engines = database.wengines.values
  const saved = histories.get(database)
  if (saved?.discs === discs && saved.engines === engines) return saved.checks
  const checks: History = new Map()
  histories.set(database, { discs, engines, checks })
  return checks
}

// The provider rebuilds equivalent immutable setups when routes change.
const signatures = new WeakMap<DiscAdviceSetup, string>()
function signature(setup: DiscAdviceSetup) {
  const saved = signatures.get(setup)
  if (saved) return saved
  const key = JSON.stringify(setup)
  signatures.set(setup, key)
  return key
}

const seconds = 10

/** Share the shortlist between the Review filters, rows, preview and Account.
 * Only the bounded set mounts workers, regardless of inventory size. */
export function CombinationProvider({
  children,
  controls,
}: {
  children: ReactNode
  controls?: boolean
}) {
  const { database } = useDatabaseContext()
  const { t } = useTranslation('disc')
  const { agents } = useDiscWatches()
  const advise = useDiscAdvice()
  const { rows } = useDataEntryBase(database.discReviews)
  const discs = useDataManagerValues(database.discs)
  const engines = useDataManagerValues(database.wengines)
  const cache = useMemo<Cache>(() => new WeakMap(), [database, discs, engines])
  const { combinationLimit: limit } = useDataEntryBase(database.discFarming)
  const [selected, request] = useState<string>()
  const history = useMemo(
    () => manualChecks(database),
    [database, discs, engines]
  )
  const comparisons = useAllDiscComparisons()
  const finish = useCallback(
    (copy: string, completed: Completed) => {
      history.set(copy, completed)
      request(undefined)
    },
    [history]
  )
  const [running, setResults] = useState(new Map<string, Check>())
  const report = useCallback((key: string, check?: Check) => {
    setResults((old) => {
      const next = new Map(old)
      if (check) next.set(key, check)
      else next.delete(key)
      return next
    })
  }, [])
  // New drops precede manual selections. Within each group, check broken
  // sets first and keep watch order for ties. Never rank different Targets by score.
  const { candidates, active, results } = useMemo(() => {
    const results = new Map(running)
    const slots = new Set(discs.map((d) => d.slotKey))
    const possible = engines.length && slots.size === allDiscSlotKeys.length
    const candidates = new Map<string, Candidate>()
    const fresh = { broken: [] as string[], others: [] as string[] }
    const manual = { broken: [] as string[], others: [] as string[] }
    let explicit: string | undefined
    for (const row of rows) {
      if ((!possible || row.decision) && !selected && !history.size) continue
      const disc = database.discs.get(row.id)
      if (!disc) continue
      const group = row.source === 'selected' ? manual : fresh
      for (const { agent, comparison, verdict } of advise(disc).checks) {
        const copy = `${agent}/${database.discReviews.copyKey(row)}`
        const key = keyOf(disc, agent)
        const saved = history.get(copy)
        const work = comparisons[agent]
        if (
          saved &&
          work?.calculation &&
          saved.setup === signature(work.setup)
        ) {
          results.set(key, {
            result: saved.result,
            toggle: () => {
              history.delete(copy)
              request(copy)
            },
          })
          continue
        }
        const swap = comparison.upgrade?.swap
        if (copy === selected) explicit = key
        else if (!possible || row.decision || !swap || swap.blocked === 'main')
          continue
        else if (swap.lostSet || swap.blocked === 'sets') group.broken.push(key)
        else if (verdict || swap.blocked) group.others.push(key)
        else continue
        candidates.set(key, { agent, disc, copy })
      }
    }
    const active = [
      ...fresh.broken,
      ...fresh.others,
      ...manual.broken,
      ...manual.others,
    ].slice(0, limit)
    if (explicit) active.unshift(explicit)
    return { candidates, active, results }
  }, [
    database,
    discs,
    engines,
    rows,
    selected,
    limit,
    advise,
    history,
    comparisons,
    running,
  ])
  return (
    <Checks.Provider value={{ results, request }}>
      {active.map((key) => {
        const candidate = candidates.get(key)!
        return (
          <Search
            key={candidate.copy}
            {...candidate}
            cache={cache}
            finish={candidate.copy === selected ? finish : undefined}
            report={report}
          />
        )
      })}
      <CombinationEvidence.Provider
        value={(disc, agent) => {
          const key = keyOf(disc, agent)
          const result = results.get(key)?.result
          if (!result) return candidates.has(key) ? 'incomplete' : undefined
          if (result.status === 'empty') return
          if (result.status !== 'done') return 'incomplete'
          return { value: result.eligibleNow, projection: result.projection }
        }}
      >
        {controls && !!rows.length && !!agents.length && (
          <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <label className="flex items-center gap-2">
              {t('combinations.limit')}
              <select
                className="h-11 rounded-md border border-input bg-background px-2 md:h-9 pointer-coarse:h-11"
                value={limit}
                onChange={(event) =>
                  database.discFarming.set({
                    combinationLimit: Number(event.target.value),
                  })
                }
              >
                {combinationLimits.map((n) => (
                  <option value={n} key={n}>
                    {n || t('combinations.manual')}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-muted-foreground">
              {t('combinations.timeLimit', { seconds })}
            </p>
          </div>
        )}
        {children}
      </CombinationEvidence.Provider>
    </Checks.Provider>
  )
}

function Search({
  agent,
  disc,
  copy,
  finish,
  cache,
  report,
}: Candidate & {
  cache: Cache
  finish?: (copy: string, completed: Completed) => void
  report: (key: string, check?: Check) => void
}) {
  const { database } = useDatabaseContext()
  const work = useDiscComparisons(agent)
  const setup = work?.setup
  const calculation = work?.calculation
  const [attempt, setAttempt] = useState<number | null>(0)
  useLayoutEffect(() => {
    if (!setup || !calculation) return
    const key = keyOf(disc, agent)
    function publish(result: Result) {
      const busy = ['running', 'queued', 'paused'].includes(result.status)
      report(key, {
        result,
        toggle: () => setAttempt(busy ? null : (attempt ?? 0) + 1),
      })
    }
    if (attempt === null) {
      publish({ status: 'canceled' })
      return () => report(key)
    }
    const remove = queueGoalWork({
      wait: (status) => publish({ status }),
      async run(signal) {
        publish({ status: 'running' })
        const timer = AbortSignal.timeout(seconds * 1000)
        const bounded = AbortSignal.any([signal, timer])
        try {
          const [{ prepareDiscSearch }, { findPinnedBuild }] =
            await Promise.all([
              import('./ownedBuilds.js'),
              import('./pinnedBuild.js'),
            ])
          bounded.throwIfAborted()
          const prepared =
            cache.get(setup) ??
            prepareDiscSearch(
              setup,
              calculation,
              database.discs.values,
              database.wengines.values
            )
          if (!prepared) return publish({ status: 'unavailable' })
          cache.set(setup, prepared)
          const maximum = discMaxLevel[disc.rarity]
          const project =
            disc.level < maximum &&
            maximum <= setup.filters.levelHigh &&
            maximum >= setup.filters.levelLow
          const result = await findPinnedBuild(
            database,
            prepared,
            disc,
            bounded,
            project ? { minimum: setup.minimum } : undefined
          )
          bounded.throwIfAborted()
          if (finish && (result.status === 'done' || result.status === 'empty'))
            return finish(copy, { setup: signature(setup), result })
          publish(result)
        } catch {
          if (!signal.aborted)
            publish({ status: timer.aborted ? 'partial' : 'failed' })
        }
      },
    })
    return () => {
      remove()
      report(key)
    }
  }, [
    database,
    agent,
    setup,
    calculation,
    disc,
    cache,
    report,
    attempt,
    copy,
    finish,
  ])
  return null
}
