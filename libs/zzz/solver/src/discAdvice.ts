import {
  type CharacterKey,
  type DiscSubStatKey,
  discSlotToMainStatKeys,
} from '@zenless-companion/zzz/consts'
import type { IDisc } from '@zenless-companion/zzz/schema'
import { getRecommendedDiscs } from '@zenless-companion/zzz/stats/recommended-discs'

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
  /** Supplied only by an eligible comparison or an explicit keep rule. */
  lockReason?: 'immediate' | 'threshold' | 'rule'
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
  const checks = watches.map(({ agent, trial, lockReason }) => {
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
      : !fits
        ? undefined
        : useful.length
          ? 'consider'
          : 'future'
    const complete =
      picks.sets.length > 0 &&
      mains.length > 0 &&
      trial.status === 'done' &&
      !substats.some(({ key, upgrades }) => upgrades && key === trial.leftOut)
    return { agent, trial, lockReason, useful, fits, verdict, complete }
  })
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
