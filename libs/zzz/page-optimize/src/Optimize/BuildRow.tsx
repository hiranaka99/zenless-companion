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
import { createContext, type ReactNode, useContext, useMemo } from 'react'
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
  const { inputs } = useBuildInputs(build)
  const calc = useMemo(
    () =>
      inputs && !deferred
        ? agentCalculator(inputs).withTag(agentTag(agent))
        : undefined,
    [inputs, agent, deferred]
  )
  return { calc, inputs }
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
  const { calc, inputs } = useRowCalculator(
    needsGear ? build : undefined,
    deferred
  )
  const target = useBuildOptTarget(useTargetDependsOnGear() ? calc : undefined)
  return (
    <ZzzSheetUiProviders calc={reuse?.calc ?? calc ?? equipped}>
      <ResolvedOptTargetContext.Provider value={reuse?.target ?? target}>
        <DeferredStatsContext.Provider value={deferred ? inputs : undefined}>
          {children}
        </DeferredStatsContext.Provider>
      </ResolvedOptTargetContext.Provider>
    </ZzzSheetUiProviders>
  )
}
