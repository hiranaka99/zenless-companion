import { discMaxLevel } from '@zenless-companion/zzz/consts'
import type { IDisc } from '@zenless-companion/zzz/schema'
import type { DiscAdvice } from './discAdvice'

export const discActions = ['locks', 'leveling', 'assess'] as const
type DiscAction = (typeof discActions)[number]

/** Classify an undecided copy once, regardless of how many Agents could use it. */
export function pendingDiscActions(
  { rarity, level }: Pick<IDisc, 'rarity' | 'level'>,
  { verdict, checks, pendingLock }: DiscAdvice
): DiscAction[] {
  if (!checks.length || verdict === 'noMatch') return []
  const actions: DiscAction[] = []
  if (pendingLock) actions.push('locks')
  if (
    (verdict === 'lock' || verdict === 'consider') &&
    level < discMaxLevel[rarity]
  )
    actions.push('leveling')
  if (!actions.length && verdict !== 'lock') actions.push('assess')
  return actions
}
