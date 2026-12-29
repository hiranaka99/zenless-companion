import {
  type CharacterKey,
  type DiscSubStatKey,
  discSlotToMainStatKeys,
} from '@zenless-companion/zzz/consts'
import type { LockStrictness } from '@zenless-companion/zzz/db'
import type { IDisc } from '@zenless-companion/zzz/schema'
import { getRecommendedDiscs } from '@zenless-companion/zzz/stats/recommended-discs'

import { isBetter } from './discRolls'
import type { DiscComparison, DiscUpgrade } from './goalUpgrades'

/** Product preferences in whole percentage points, independent of the roll model. */
export const lockPresets = {
  generous: { chance: 25, useful: 0, otherSets: true },
  balanced: { chance: 50, useful: 1, otherSets: false },
  strict: { chance: 75, useful: 2, otherSets: false },
} as const

export const balancedChance = lockPresets.balanced.chance / 100

export type { DiscComparison } from './goalUpgrades'

function improvement(chance: number, upgrade?: DiscUpgrade, projected = false) {
  if (!upgrade) return
  const { current, swap, eligibleBest } = upgrade
  if (!projected && !swap.blocked && isBetter(swap.value, current))
    return 'immediate'
  if (eligibleBest === undefined || !isBetter(eligibleBest, current)) return
  if (upgrade.kind === 'rolled' && upgrade.chance >= chance / 100)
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
  /** Current score only when eligible now. A projected roll is never a current score. */
  combination?: 'incomplete' | { value?: number; projection?: DiscUpgrade }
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
  confirmedLock?: boolean,
  strictness: LockStrictness = 'balanced'
) {
  const criteria =
    typeof strictness === 'string' ? lockPresets[strictness] : strictness
  const checks = watches.map(
    ({
      agent,
      trial,
      comparison = { status: 'unavailable' },
      lockReason: reason,
      combination,
    }) => {
      const gain = improvement(criteria.chance, comparison.upgrade)
      const result = combination === 'incomplete' ? undefined : combination
      const potential = improvement(criteria.chance, result?.projection, true)
      const better =
        result?.value !== undefined &&
        comparison.upgrade &&
        isBetter(result.value, comparison.upgrade.current)
      const lockReason =
        reason ??
        (gain === 'immediate'
          ? gain
          : better
            ? 'rearranged'
            : gain === 'threshold'
              ? gain
              : potential === 'threshold'
                ? 'projected'
                : undefined)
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
      const considerProfile = fits && useful.length >= criteria.useful
      const otherSet =
        criteria.otherSets &&
        !fits &&
        mains.includes(mainStatKey) &&
        useful.length > 0
      const verdict: keyof typeof priority | undefined = lockReason
        ? 'lock'
        : gain === 'possible' || potential === 'possible' || considerProfile
          ? 'consider'
          : fits || otherSet
            ? 'future'
            : undefined
      const profileComplete =
        picks.sets.length > 0 &&
        mains.length > 0 &&
        trial.status === 'done' &&
        !substats.some(({ key, upgrades }) => upgrades && key === trial.leftOut)
      const complete =
        combination !== 'incomplete' &&
        profileComplete &&
        comparison.status === 'done' &&
        comparison.upgrade.kind !== 'unknown'
      return {
        agent,
        trial,
        profileComplete,
        comparison,
        lockReason,
        belowCutoff:
          !lockReason &&
          ((gain === 'possible' && comparison.upgrade?.kind === 'rolled') ||
            (potential === 'possible' && result?.projection?.kind === 'rolled'))
            ? criteria.chance
            : undefined,
        useful,
        fits,
        otherSet,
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
