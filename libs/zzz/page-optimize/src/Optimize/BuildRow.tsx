import type { BuildGear } from '@zenless-companion/zzz/db'
import { useCharacterContext } from '@zenless-companion/zzz/db-ui'
import type { Calculator } from '@zenless-companion/zzz/formula'
import {
  agentCalculator,
  agentTag,
  type CalculatorInputs,
  ResolvedOptTargetContext,
  useBuildInputs,
  useBuildOptTarget,
  type useResolvedOptTarget,
  ZzzSheetUiProviders,
} from '@zenless-companion/zzz/formula-ui'
import {
  createContext,
  type ReactNode,
  Suspense,
  useContext,
  useEffect,
  useMemo,
  useReducer,
} from 'react'
import {
  keyStatsOf,
  type PinnedBuild,
  useTargetDependsOnGear,
} from './BuildSummary'

export const EquippedContext = createContext<{
  calc: Calculator
  target: ReturnType<typeof useResolvedOptTarget>
} | null>(null)

export const DeferredStatsContext = createContext<CalculatorInputs | undefined>(
  undefined
)

export function useRowCalculator(
  build: BuildGear | undefined,
  deferred = false
) {
  const agent = useCharacterContext()!.key
  const { inputs, pending } = useBuildInputs(build)
  const calc = useMemo(
    () =>
      inputs && !pending && !deferred
        ? agentCalculator(inputs).withTag(agentTag(agent))
        : undefined,
    [inputs, pending, agent, deferred]
  )
  return { calc, inputs, pending }
}

/** A row shares one calculation across its score, hit shares, stats and sheet. */
export function BuildRow({
  build,
  pinned,
  collapsed,
  dim,
  children,
}: {
  build: BuildGear
  collapsed?: boolean
  dim?: string
  pinned?: PinnedBuild
  children: ReactNode
}) {
  const { calc: equipped } = useContext(EquippedContext)!
  const reuse = pinned?.build === build ? pinned : undefined
  // A saved baseline needs live scores even for collapsed results.
  const deferred = !!collapsed && (!pinned || pinned.value !== undefined)
  const needsGear = !reuse && (!deferred || keyStatsOf(dim).length > 0)
  const { calc, inputs, pending } = useRowCalculator(
    needsGear ? build : undefined,
    deferred
  )
  // Keep the controls mounted while the gear loads. The loader records
  // both successes and errors, so read it again when the request settles.
  const [, retry] = useReducer((version: number) => version + 1, 0)
  useEffect(() => {
    if (!pending) return
    let active = true
    const refresh = () => {
      if (active) retry()
    }
    pending.then(refresh, refresh)
    return () => {
      active = false
    }
  }, [pending])
  const target = useBuildOptTarget(useTargetDependsOnGear() ? calc : undefined)
  return (
    <ZzzSheetUiProviders calc={reuse?.calc ?? calc ?? equipped}>
      <ResolvedOptTargetContext.Provider value={reuse?.target ?? target}>
        <DeferredStatsContext.Provider value={deferred ? inputs : undefined}>
          <LoadingContext.Provider value={!!pending}>
            {children}
          </LoadingContext.Provider>
        </DeferredStatsContext.Provider>
      </ResolvedOptTargetContext.Provider>
    </ZzzSheetUiProviders>
  )
}

const LoadingContext = createContext(false)

/** Only the parts of a row that read its calculator have to wait. */
export function BuildCalculation({
  children,
  fallback,
}: {
  children: ReactNode
  fallback: ReactNode
}) {
  const loading = useContext(LoadingContext)
  return loading ? (
    fallback
  ) : (
    <Suspense fallback={fallback}>{children}</Suspense>
  )
}
