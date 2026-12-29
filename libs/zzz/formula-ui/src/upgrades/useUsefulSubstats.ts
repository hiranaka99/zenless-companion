import type {
  CharacterKey,
  DiscSubStatKey,
} from '@zenless-companion/zzz/consts'
import { isBetter } from '@zenless-companion/zzz/solver'
import { useMemo } from 'react'
import { discChanges } from './discChanges'
import { tryChanges } from './trialChanges'
import { useAgentSetup } from './useAgentSetup'
import { useUpgradeWork } from './useUpgradeWork'

export type SubstatAdvice = {
  status: 'noDiscs' | 'working' | 'failed' | 'unavailable' | 'partial' | 'done'
  useful: DiscSubStatKey[]
  /** This stat is the main stat of every worn disc, so it couldn't be tested. */
  leftOut?: DiscSubStatKey
  recommended: boolean
}

/**
 * One extra roll on the equipped build, independent of any particular drop.
 * Only compare to the Agent's own saved or recommended Target. Use once per
 * Agent inside ValidatedTeams, and share the result across their drops.
 */
export function useUsefulSubstats(key: CharacterKey): SubstatAdvice {
  const setup = useAgentSetup(key)
  const inputs = useMemo(() => {
    if (!setup?.agent.discs.length) return []
    const { rolls, leftOutRoll } = discChanges(setup.agent)
    return [{ setup, changes: rolls.map(({ change }) => change), leftOutRoll }]
  }, [setup])
  const [input] = inputs
  const result = useUpgradeWork(inputs, tryChanges).get(input)
  const advice: SubstatAdvice = {
    status: 'noDiscs',
    useful: [],
    leftOut: input?.leftOutRoll,
    recommended: !setup?.savedHits.length,
  }
  if (!input) return advice
  if (result?.state !== 'done')
    return { ...advice, status: result?.state ?? 'working' }
  let checked = 0
  for (const { change, current, value } of result.found) {
    const stat = change.build?.extraRolls?.[0]
    if (
      !stat ||
      current === undefined ||
      value === undefined ||
      !Number.isFinite(value - current)
    )
      continue
    checked++
    if (isBetter(value, current)) advice.useful.push(stat)
  }
  advice.status = !checked
    ? 'unavailable'
    : checked < input.changes.length
      ? 'partial'
      : 'done'
  return advice
}
