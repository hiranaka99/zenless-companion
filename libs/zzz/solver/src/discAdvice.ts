import {
  type CharacterKey,
  type DiscSubStatKey,
  discSlotToMainStatKeys,
} from '@zenless-companion/zzz/consts'
import type { IDisc } from '@zenless-companion/zzz/schema'
import { getRecommendedDiscs } from '@zenless-companion/zzz/stats/recommended-discs'

import { isBetter } from './discRolls'
import type { DiscComparison, DiscUpgrade } from './goalUpgrades'

/** Product preference. A tie with the equipped build is never a gain. */
export const balancedChance = 0.5

export type { DiscComparison } from './goalUpgrades'

function improvement(upgrade?: DiscUpgrade) {
  if (!upgrade) return
  const { current, swap, eligibleBest } = upgrade
  if (!swap.blocked && isBetter(swap.value, current)) return 'immediate'
  if (eligibleBest === undefined || !isBetter(eligibleBest, current)) return
  if (upgrade.kind === 'rolled' && upgrade.chance >= balancedChance)
    return 'threshold'
  return 'possible'
}

export type SubstatAdvice = {
  status: 'noDiscs' | 'working' | 'failed' | 'unavailable' | 'partial' | 'done'
  useful: DiscSubStatKey[]
  /** This stat was the main stat of every worn disc and couldn't be tested. */
  leftOut?: DiscSubStatKey
  recommended: boolean
}

export type WatchEvidence = {
  agent: CharacterKey
  trial: Omit<SubstatAdvice, 'recommended'>
  comparison?: DiscComparison
  /** A manual keep rule is independent of the measured Swap. */
  lockReason?: 'rule'
}

const priority = { lock: 3, consider: 2, future: 1 }

/** One copy, in watch order. No Target scores cross this boundary. */
export function getDiscAdvice(
  {
    setKey,
    slotKey,
    mainStatKey,
    substats,
  }: Pick<IDisc, 'setKey' | 'slotKey' | 'mainStatKey' | 'substats'>,
  watches: readonly WatchEvidence[],
  confirmedLock?: boolean
) {
  const checks = watches.map(
    ({
      agent,
      trial,
      comparison = { status: 'unavailable' },
      lockReason: reason,
    }) => {
      const gain = improvement(comparison.upgrade)
      const lockReason = reason ?? (gain === 'possible' ? undefined : gain)
      const picks = getRecommendedDiscs(agent)
      const mains =
        slotKey === '1' || slotKey === '2' || slotKey === '3'
          ? discSlotToMainStatKeys[slotKey]
          : picks[`slot${slotKey}`]
      const fits = picks.sets.includes(setKey) && mains.includes(mainStatKey)
      const useful =
        trial.status === 'done' || trial.status === 'partial'
          ? trial.useful.filter((stat) =>
              substats.some(({ key, upgrades }) => key === stat && upgrades)
            )
          : []
      const verdict: keyof typeof priority | undefined = lockReason
        ? 'lock'
        : gain === 'possible'
          ? 'consider'
          : !fits
            ? undefined
            : useful.length
              ? 'consider'
              : 'future'
      const profileComplete =
        picks.sets.length > 0 &&
        mains.length > 0 &&
        trial.status === 'done' &&
        !substats.some(({ key, upgrades }) => upgrades && key === trial.leftOut)
      const complete =
        profileComplete &&
        comparison.status === 'done' &&
        comparison.upgrade.kind !== 'unknown'
      return {
        agent,
        trial,
        profileComplete,
        comparison,
        lockReason,
        useful,
        fits,
        verdict,
        complete,
      }
    }
  )
  // Stable sort preserves player priority for equal evidence.
  const [primary, ...alternatives] = checks
    .filter((check) => check.verdict)
    .sort(
      (a, b) =>
        priority[b.verdict!] - priority[a.verdict!] ||
        b.useful.length - a.useful.length
    )
  const verdict =
    primary?.verdict ??
    (checks.length && checks.every((check) => check.complete)
      ? ('noMatch' as const)
      : undefined)
  return {
    checks,
    primary,
    alternatives,
    verdict,
    pendingLock: verdict === 'lock' && confirmedLock !== true,
  }
}

export type DiscAdvice = ReturnType<typeof getDiscAdvice>

export { discActions, pendingDiscActions } from './discActions'
