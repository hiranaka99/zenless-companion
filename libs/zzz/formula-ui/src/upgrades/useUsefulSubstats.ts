import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { getMainCharacterKey, type Team } from '@zenless-companion/zzz/db'
import { isBetter, type SubstatAdvice } from '@zenless-companion/zzz/solver'
import { useMemo } from 'react'
import { discChanges } from './discChanges'
import { tryChanges } from './trialChanges'
import { useAgentSetup } from './useAgentSetup'
import { useUpgradeWork } from './useUpgradeWork'

export type { SubstatAdvice } from '@zenless-companion/zzz/solver'

/**
 * One extra roll on the equipped build, independent of any particular drop.
 * A saved goal can score the geared member against a teammate’s Target. Use once per
 * Agent inside ValidatedTeams, and share the result across their drops.
 */
export function useUsefulSubstats(
  key: CharacterKey,
  team?: Team
): SubstatAdvice {
  const setup = useAgentSetup(team ? getMainCharacterKey(team) : key, team)
  const inputs = useMemo(() => {
    if (!setup) return []
    const geared = [setup.agent, ...setup.teammates].find(
      (member) => member.character.key === key
    )
    if (!geared?.discs.length) return []
    const { rolls, leftOutRoll } = discChanges(geared)
    return [{ setup, changes: rolls.map(({ change }) => change), leftOutRoll }]
  }, [setup, key])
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
