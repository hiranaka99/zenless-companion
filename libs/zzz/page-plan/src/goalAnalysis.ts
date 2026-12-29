import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  discStatsChanged,
  type OptimizationGoal,
  teamCharacterKeys,
  wengineStatsChanged,
  type ZzzDatabase,
} from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { queueGoalWork } from '@zenless-companion/zzz/page-optimize/goal-search'
import { useSyncExternalStore } from 'react'
import { formulaVersion } from './GoalHistory'

type Analysis<T> = (
  db: ZzzDatabase,
  goal: OptimizationGoal,
  signal: AbortSignal
) => Promise<T | undefined>
type Options<T> = {
  includePlan?: boolean
  isPartial?: (result: T) => boolean
}
type State<T> =
  | { status: 'done'; result: T }
  | {
      status:
        | 'pending'
        | 'stale'
        | 'queued'
        | 'paused'
        | 'running'
        | 'interrupted'
        | 'partial'
        | 'failed'
        | 'unavailable'
      result?: never
    }

export const analysisAction = {
  pending: 'cancel',
  stale: 'cancel',
  queued: 'cancel',
  paused: 'cancel',
  running: 'cancel',
  failed: 'retry',
  interrupted: 'retry',
  partial: 'retry',
  unavailable: 'retry',
  done: 'refresh',
} as const satisfies Record<
  State<unknown>['status'],
  'retry' | 'cancel' | 'refresh'
>

// Compare changed inventory snapshots once across all goals. A sync may
// replace identical rows. Owners matter for swaps, locks and notes do not.
const inventories = new WeakMap<
  ZzzDatabase,
  {
    discs: ZzzDatabase['discs']['values']
    engines: ZzzDatabase['wengines']['values']
    revision: number
  }
>()
function samePieces<T extends { id: string; location: string }>(
  before: readonly T[],
  after: readonly T[],
  changed: (a: T, b: T) => boolean
) {
  return (
    before === after ||
    (before.length === after.length &&
      after.every((piece, i) => {
        const old = before[i]
        return (
          old === piece ||
          (old.id === piece.id &&
            old.location === piece.location &&
            !changed(old, piece))
        )
      }))
  )
}
function inventoryRevision(db: ZzzDatabase) {
  const previous = inventories.get(db)
  const discs = db.discs.values
  const engines = db.wengines.values
  if (previous?.discs === discs && previous.engines === engines)
    return previous.revision
  let revision = previous?.revision ?? 0
  if (
    !previous ||
    !samePieces(previous.discs, discs, discStatsChanged) ||
    !samePieces(previous.engines, engines, wengineStatsChanged)
  )
    revision++
  inventories.set(db, { discs, engines, revision })
  return revision
}

// A route change can leave a solver between subscribers. Let it finish for
// the same account, but release its slot immediately when another takes over.
const detached = new Map<() => void, ZzzDatabase>()

function analysisStore<T>(
  db: ZzzDatabase,
  agent: CharacterKey,
  analyze: Analysis<T>,
  { includePlan, isPartial }: Options<T>
) {
  const listeners = new Set<() => void>()
  const active = () =>
    db.optimizationGoals.get().goals.find((g) => g.agent === agent)
  function inputs() {
    const goal = active()
    if (!goal) return
    const plans = includePlan ? db.plans.get().plans : undefined
    const plan = plans?.find((row) => row.agent === agent)
    // planWengines reserves worn copies, then assigns others in plan order.
    const engine = plan?.wengine?.key
    const competing =
      engine &&
      plans
        ?.filter((row) => row.wengine?.key === engine)
        .map((row) => row.agent)
    // History and list order aren't calculation inputs.
    return JSON.stringify([
      formulaVersion,
      agent,
      goal.minimum,
      goal.team,
      goal.filters,
      teamCharacterKeys(goal.team).map((key) => db.chars.get(key)),
      db.chars.keys.filter((key) => db.charMeta.get(key).keepGear),
      inventoryRevision(db),
      plan,
      competing,
    ])
  }
  const stale: State<T> = { status: 'stale' }
  let state: State<T> = { status: 'pending' }
  let key = inputs()
  let timer: ReturnType<typeof setTimeout> | undefined
  let remove: (() => void) | undefined
  function publish(next: State<T>) {
    state = next
    listeners.forEach((notify) => notify())
  }
  function stop() {
    clearTimeout(timer)
    remove?.()
    remove = undefined
  }
  function search() {
    if (!active() || !listeners.size) return
    stop()
    key = inputs()
    remove = queueGoalWork({ run, wait: (status) => publish({ status }) })
  }
  async function run(signal: AbortSignal) {
    const goal = active()
    if (!goal || key !== inputs() || !db.isActive()) {
      release()
      return
    }
    publish({ status: 'running' })
    try {
      const result = await analyze(db, goal, signal)
      if (signal.aborted || key !== inputs() || !db.isActive()) return
      if (result === undefined) publish({ status: 'unavailable' })
      else if (isPartial?.(result)) publish({ status: 'partial' })
      else publish({ status: 'done', result })
    } catch {
      if (!signal.aborted && key === inputs() && db.isActive())
        publish({ status: 'failed' })
    } finally {
      if (!signal.aborted && !listeners.size) release()
    }
  }
  function update() {
    const next = inputs()
    if (key === next) return
    stop()
    key = next
    publish(stale)
    if (!listeners.size) release()
    else if (key) timer = setTimeout(search, 350)
  }
  let unfollow: (() => void)[] = []
  function release() {
    detached.delete(release)
    unfollow.forEach((unsubscribe) => unsubscribe())
    unfollow = []
    stop()
    if (
      state.status === 'running' ||
      state.status === 'paused' ||
      state.status === 'queued'
    )
      state = { status: 'pending' }
  }
  function subscribe(notify: () => void) {
    for (const [discard, previous] of detached) if (previous !== db) discard()
    detached.delete(release)
    listeners.add(notify)
    if (!unfollow.length) {
      unfollow = [
        db.optimizationGoals.follow(update),
        db.chars.followStore(update),
        db.charMeta.followStore(update),
        db.discs.followStore(update),
        db.wengines.followStore(update),
      ]
      if (includePlan) unfollow.push(db.plans.follow(update))
      if (key !== inputs()) update()
      else if (state.status === 'pending' || state.status === 'stale')
        timer = setTimeout(search, 350)
    }
    return () => {
      listeners.delete(notify)
      if (listeners.size) return
      if (
        (state.status === 'running' || state.status === 'paused') &&
        db.isActive()
      )
        detached.set(release, db)
      else release()
    }
  }
  return {
    subscribe,
    snapshot: () => (key === inputs() ? state : stale),
    search,
    cancel() {
      stop()
      publish({ status: 'interrupted' })
    },
  }
}

const inactive = () => () => {}

/** Define once per analysis so Account and Plan share the same live result. */
export function createGoalAnalysis<T>(
  analyze: Analysis<T>,
  options: Options<T> = {}
) {
  const cache = new WeakMap<
    ZzzDatabase,
    Map<CharacterKey, ReturnType<typeof analysisStore<T>>>
  >()
  return (database: ZzzDatabase, agent: CharacterKey) => {
    let stores = cache.get(database)
    if (!stores) {
      stores = new Map()
      cache.set(database, stores)
    }
    let store = stores.get(agent)
    if (!store) {
      store = analysisStore(database, agent, analyze, options)
      stores.set(agent, store)
    }
    return store
  }
}

export function useGoalAnalysis<T>(
  analysis: ReturnType<typeof createGoalAnalysis<T>>,
  { agent }: OptimizationGoal,
  enabled = true
) {
  const { database } = useDatabaseContext()
  const store = analysis(database, agent)
  const state = useSyncExternalStore(
    enabled ? store.subscribe : inactive,
    store.snapshot
  )
  return {
    state: enabled ? state : undefined,
    search: store.search,
    cancel: store.cancel,
    isCurrent: () =>
      enabled && database.isActive() && state === store.snapshot(),
  }
}
