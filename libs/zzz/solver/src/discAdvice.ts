import type {
  CharacterKey,
  DiscSubStatKey,
} from '@zenless-companion/zzz/consts'
import type { DiscRule } from '@zenless-companion/zzz/db'
import type { IDisc } from '@zenless-companion/zzz/schema'
import {
  type DiscGuide,
  getRecommendedDiscs,
  recommendedMainStats,
} from '@zenless-companion/zzz/stats/recommended-discs'

import { isBetter } from './discRolls'
import type { DiscComparison, DiscUpgrade } from './goalUpgrades'

export type { DiscComparison } from './goalUpgrades'

function couldImprove(upgrade?: DiscUpgrade) {
  return (
    upgrade?.eligibleBest !== undefined &&
    isBetter(upgrade.eligibleBest, upgrade.current)
  )
}

function improvement(
  upgrade: DiscUpgrade | undefined,
  combination: WatchEvidence['combination']
) {
  if (
    upgrade &&
    !upgrade.swap.blocked &&
    isBetter(upgrade.swap.value, upgrade.current)
  )
    return 'immediate'
  const result = combination === 'incomplete' ? undefined : combination
  if (
    upgrade &&
    result?.value !== undefined &&
    isBetter(result.value, upgrade.current)
  )
    return 'rearranged'
  return couldImprove(upgrade) || couldImprove(result?.projection)
    ? 'potential'
    : undefined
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
  guide?: DiscGuide
  trial: Omit<SubstatAdvice, 'recommended'>
  comparison?: DiscComparison
  /** Current score only when eligible now. A projected roll is never a current score. */
  combination?: 'incomplete' | { value?: number; projection?: DiscUpgrade }
  rules?: readonly DiscRule[]
}

type RuleDisc = Pick<IDisc, 'setKey' | 'slotKey' | 'mainStatKey' | 'substats'> &
  Partial<Pick<IDisc, 'level'>>

/** The editor and saved rules use the same observed copy. Preferred stats
 * contribute to the starting minimum but aren't individual requirements.
 * A disc can't roll its main stat as a substat, so the main stat meets its own
 * requirement and the minimum never asks for more lines than could appear. */
export function checkDiscRule(
  rule: DiscRule,
  disc: RuleDisc,
  comparison: DiscComparison,
  startingKeys?: readonly DiscSubStatKey[]
) {
  const { setKey, slotKey, mainStatKey, substats, level } = disc
  const present = (stat: DiscSubStatKey) =>
    substats.some(({ key, upgrades }) => key === stat && upgrades > 0)
  const set = !rule.sets.length || rule.sets.includes(setKey)
  const slot = rule.slots.includes(slotKey)
  const main = rule.mains[slotKey]?.includes(mainStatKey) ?? true
  const missing = rule.required.filter(
    (stat) => stat !== mainStatKey && !present(stat)
  )
  const preferred = rule.preferred.filter(present)
  const useful = [...rule.required, ...rule.preferred].filter(
    (stat) => stat !== mainStatKey
  )
  const minimum = Math.min(rule.starting, useful.length)
  const starting =
    level === 0
      ? useful.filter(present).length
      : startingKeys &&
        useful.filter((key) => startingKeys.includes(key)).length
  const upgrade = comparison.upgrade
  // Use the unrounded mean of the same scenarios shown in Disc Review.
  // This assumes equal weights for all legal fourth stats, including misses.
  const fourth = upgrade?.fourthChances
  const chance = fourth?.length
    ? fourth.reduce((sum, outcome) => sum + outcome.chance, 0) / fourth.length
    : upgrade?.kind === 'rolled'
      ? upgrade.chance
      : undefined
  const chanceMet =
    rule.chance !== undefined && chance !== undefined
      ? chance >= rule.chance / 100
      : undefined
  const misses =
    !set ||
    !slot ||
    !main ||
    missing.length > 0 ||
    (starting !== undefined && starting < minimum) ||
    chanceMet === false
  const unknown =
    !misses &&
    ((minimum > 0 && starting === undefined) ||
      (rule.chance !== undefined && chance === undefined))
  return {
    rule,
    set,
    slot,
    main,
    missing,
    preferred,
    starting,
    minimum,
    chance,
    averaged: !!fourth?.length,
    chanceMet,
    unknown,
    matched: !misses && !unknown,
  }
}

const priority = { lock: 3, consider: 2, future: 1 }

/** One copy, in watch order. No Target scores cross this boundary. */
export function getDiscAdvice(
  disc: RuleDisc,
  watches: readonly WatchEvidence[],
  confirmedLock?: boolean,
  startingKeys?: readonly DiscSubStatKey[]
) {
  const { setKey, slotKey, mainStatKey, substats } = disc
  const checks = watches.map(
    ({
      agent,
      trial,
      guide,
      comparison = { status: 'unavailable' },
      combination,
      rules: savedRules = [],
    }) => {
      const gain = improvement(comparison.upgrade, combination)
      const rules = savedRules
        .filter((rule) => rule.enabled && rule.agent === agent)
        .map((rule) => checkDiscRule(rule, disc, comparison, startingKeys))
      const picks = guide ?? getRecommendedDiscs(agent)
      const { stats: mains } = recommendedMainStats(picks, slotKey)
      const fits = picks.sets.includes(setKey) && mains.includes(mainStatKey)
      const selected = guide?.useful
      const candidates =
        selected ??
        (trial.status === 'done' || trial.status === 'partial'
          ? trial.useful
          : [])
      const useful = candidates.filter(
        (stat) =>
          stat !== mainStatKey &&
          substats.some(({ key, upgrades }) => key === stat && upgrades)
      )
      // Only a watched Agent’s enabled rules can recommend a lock.
      const matchedRule = rules.find((result) => result.matched)?.rule
      const verdict: keyof typeof priority | undefined = matchedRule
        ? 'lock'
        : gain || (fits && useful.length > 0)
          ? 'consider'
          : fits
            ? 'future'
            : undefined
      const profileComplete =
        picks.sets.length > 0 &&
        mains.length > 0 &&
        (!!selected ||
          (trial.status === 'done' &&
            !substats.some(
              ({ key, upgrades }) => upgrades && key === trial.leftOut
            )))
      const complete =
        combination !== 'incomplete' &&
        profileComplete &&
        comparison.status === 'done' &&
        comparison.upgrade.kind !== 'unknown' &&
        !rules.some((result) => result.unknown)
      return {
        agent,
        trial,
        manualSubstats: !!selected,
        profileComplete,
        comparison,
        gain,
        matchedRule,
        rules,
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
    startingKeys,
    primary,
    alternatives,
    verdict,
    pendingLock: verdict === 'lock' && confirmedLock !== true,
  }
}

export type DiscAdvice = ReturnType<typeof getDiscAdvice>

export { discActions, pendingDiscActions } from './discActions'
