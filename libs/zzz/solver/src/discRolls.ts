import {
  allDiscSubStatKeys,
  type DiscSubStatKey,
  discMaxLevel,
  discSubstatRollData,
} from '@zenless-companion/zzz/consts'
import type { ICachedDisc } from '@zenless-companion/zzz/db'

type Substat = { key: DiscSubStatKey; upgrades: number }

/** What a calculation needs to know about a disc. */
export type DiscStats = Pick<
  ICachedDisc,
  'setKey' | 'rarity' | 'mainStatKey' | 'level' | 'substats'
>
type FinishedDisc = Omit<DiscStats, 'substats'> & { substats: Substat[] }

/** Levels between two rolls, for every rank:
 * https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/FileCfg/EquipmentRarityTemplateTb.json#L293-L297
 */
const levelsPerRoll = 3
/**
 * The most substats that a disc can have, and what a roll does before then: it
 * adds a missing substat, and raises one only once there are four.
 *
 * Unverified: the game says only that a roll "generates" or "enhances" a random
 * sub-stat, and its tables have neither the number nor the order. Both are from
 * a guide: https://beebom.com/zenless-zone-zero-how-get-upgrade-drive-discs
 * (texts: https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/TextMap/TextMap_ENTemplateTb.json#L126091-L126098).
 * `method.assumeOrder` in upgrades.json tells the player about the order.
 */
const maxSubstats = 4

/**
 * How likely a roll is to raise a substat, relative to the disc's others.
 *
 * Unverified assumption: they are all equally likely. The game says only that a
 * roll "enhances a random sub-stat", and no reliable source has the odds. This is
 * the one place to correct if one turns up. `method.assumeOdds` in
 * upgrades.json tells the player about it.
 */
const rollWeight = (_key: DiscSubStatKey) => 1

/** The rolls that a disc still gets on its way to its maximum level. */
export function remainingRolls({
  rarity,
  level,
}: Pick<DiscStats, 'rarity' | 'level'>) {
  const { numUpgrades } = discSubstatRollData[rarity]
  return Math.max(0, numUpgrades - Math.floor(level / levelsPerRoll))
}

export const isMaxLevel = ({
  rarity,
  level,
}: Pick<DiscStats, 'rarity' | 'level'>) => level >= discMaxLevel[rarity]

type GivenFourth = { key: DiscSubStatKey; probability: number }
type FourthChance = { key: DiscSubStatKey; chance: number }

/** Each possible fourth stat has its own distribution of later rolls.
 * Include filter misses in the denominator, without assigning drop weights. */
export class FourthStatOdds {
  private totals = new Map<DiscSubStatKey, { wins: number; total: number }>()

  add({ key, probability }: GivenFourth, success: boolean) {
    const outcomes = this.totals.get(key) ?? { wins: 0, total: 0 }
    outcomes.total += probability
    if (success) outcomes.wins += probability
    this.totals.set(key, outcomes)
  }

  results(): FourthChance[] | undefined {
    if (!this.totals.size) return
    return Array.from(this.totals, ([key, { wins, total }]) => ({
      key,
      chance: wins / total,
    }))
  }
}

type RollOutcome =
  /** No rolls are left, so there is one result. */
  | { kind: 'exact'; value: number }
  /** Every remaining roll raises one of four known substats. */
  | {
      kind: 'rolled'
      /** From 0 to 1, that the finished disc beats the current value. */
      chance: number
      average: number
      worst: number
      best: number
    }
  /** The odds of the substats that it still gains are unknown. */
  | { kind: 'unknown'; worst: number; best: number }

export type RollResult = RollOutcome & {
  /** Chance of improving the equipped build given each possible fourth stat. */
  fourthChances?: FourthChance[]
}

/** Leaves out differences that are only rounding. */
export const isBetter = (value: number, current: number) =>
  value - current > 1e-9 * Math.abs(current)

/**
 * Scores a disc as it would be at its maximum level, for every way its remaining
 * rolls can fall. Results with the same rolls in another order are one result.
 * @param rolls See `remainingRolls`
 * @param current The value that the finished disc has to beat
 */
export function scoreRolls(
  disc: DiscStats,
  rolls: number,
  score: (disc: FinishedDisc) => number,
  current: number
): RollResult {
  let worst = Number.POSITIVE_INFINITY
  let best = Number.NEGATIVE_INFINITY
  let chance = 0
  let average = 0
  let canFail = false
  const fourth = new FourthStatOdds()
  const kind = forEachRoll(
    disc,
    rolls,
    (finished, probability, givenFourth) => {
      const value = score(finished)
      worst = Math.min(worst, value)
      best = Math.max(best, value)
      if (givenFourth) fourth.add(givenFourth, isBetter(value, current))
      if (probability === undefined) return
      average += probability * value
      if (isBetter(value, current)) chance += probability
      else canFail = true
    }
  )
  if (kind === 'exact') return { kind, value: best }
  if (kind === 'unknown')
    return { kind, worst, best, fourthChances: fourth.results() }
  // Added up, the probabilities can miss 1 by a rounding error.
  return { kind, chance: canFail ? chance : 1, average, worst, best }
}

/**
 * Visit each legal finished disc once. For three known lines, keep the odds
 * of later enhancements conditional on the fourth stat. Its own drop weight
 * is unknown, so the unconditional probability stays undefined.
 * https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/TextMap/TextMap_ENTemplateTb.json#L126091-L126098
 */
export function forEachRoll(
  disc: DiscStats,
  rolls: number,
  visit: (
    disc: FinishedDisc,
    probability: number | undefined,
    givenFourth?: GivenFourth
  ) => void
): RollResult['kind'] {
  const known: Substat[] = []
  for (const { key, upgrades } of disc.substats)
    if (key && upgrades) known.push({ key, upgrades })
  const finish = (
    substats: Substat[],
    probability?: number,
    givenFourth?: GivenFourth
  ) =>
    visit(
      { ...disc, level: discMaxLevel[disc.rarity], substats },
      probability,
      givenFourth
    )
  if (!rolls) {
    finish(known, 1)
    return 'exact'
  }

  // Missing substats come first, see `maxSubstats`.
  const gained = Math.min(rolls, Math.max(0, maxSubstats - known.length))
  if (!gained) {
    forEachSpread(known, rolls, finish)
    return 'rolled'
  }
  const pool = allDiscSubStatKeys.filter(
    (key) =>
      key !== disc.mainStatKey && !known.some((substat) => substat.key === key)
  )
  forEachChoice(pool, gained, (keys) =>
    forEachSpread(
      [...known, ...keys.map((key) => ({ key, upgrades: 1 }))],
      rolls - gained,
      (raised, probability) =>
        finish(
          raised,
          undefined,
          known.length === maxSubstats - 1
            ? { key: keys[0], probability }
            : undefined
        )
    )
  )
  return 'unknown'
}

/** Every way to spread the rolls over the substats, with its probability. */
function forEachSpread(
  substats: Substat[],
  rolls: number,
  visit: (substats: Substat[], probability: number) => void
) {
  const raised = [...substats]
  /** The weight of the substats from `index` on. */
  const weights = substats.map((_, index) =>
    substats.slice(index).reduce((sum, { key }) => sum + rollWeight(key), 0)
  )
  function spread(index: number, left: number, probability: number) {
    const { key, upgrades } = substats[index]
    if (index === substats.length - 1) {
      raised[index] = { key, upgrades: upgrades + left }
      visit([...raised], probability)
      return
    }
    // Given the rolls of the earlier substats, this one's are binomial.
    const hit = rollWeight(key) / weights[index]
    let ways = 1
    for (let hits = 0; hits <= left; hits++) {
      raised[index] = { key, upgrades: upgrades + hits }
      spread(
        index + 1,
        left - hits,
        probability * ways * hit ** hits * (1 - hit) ** (left - hits)
      )
      ways = (ways * (left - hits)) / (hits + 1)
    }
  }
  spread(0, rolls, 1)
}

function forEachChoice<T>(
  pool: readonly T[],
  count: number,
  visit: (choice: T[]) => void,
  chosen: T[] = []
) {
  if (chosen.length === count) return visit(chosen)
  pool.forEach((item, i) => {
    forEachChoice(pool.slice(i + 1), count, visit, [...chosen, item])
  })
}
