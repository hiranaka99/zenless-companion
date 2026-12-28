import type { BangbooEffect } from '@zenless-companion/zzz/db'
import {
  bangbooEffect,
  TeamEntriesContext,
  useResolvedOptTarget,
  useZzzCalcContext,
} from '@zenless-companion/zzz/formula-ui'
import { useContext, useMemo } from 'react'

/** What the squad's Bangboo does for the Agent whose target it is. */
export function useBangbooEffect(): BangbooEffect | undefined {
  const calc = useZzzCalcContext()
  const { squad } = useContext(TeamEntriesContext)!
  const target = useResolvedOptTarget()
  return (
    useMemo(
      () => calc && bangbooEffect(calc, squad, target.agent, target),
      [calc, squad, target]
    ) ?? undefined
  )
}
