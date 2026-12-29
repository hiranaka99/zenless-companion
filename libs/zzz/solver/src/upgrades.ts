import { objKeyMap, objMap } from '@zenless-companion/common/util'
import {
  compile,
  foldBranches,
  type Range,
} from '@zenless-companion/pando/engine'
import {
  allDiscSetKeys,
  allDiscSlotKeys,
  type CharacterKey,
  type DiscSlotKey,
  isDiscSetKey,
} from '@zenless-companion/zzz/consts'
import type {
  ICachedDisc,
  ICachedWengine,
  OptConfig,
  StatFilter,
} from '@zenless-companion/zzz/db'
import {
  type Calculator,
  loadFormulaSheets,
} from '@zenless-companion/zzz/formula'
import { buildDetachedSolverBase, type TargetFrame } from './config'
import {
  type DiscStats,
  isBetter,
  isMaxLevel,
  type RollResult,
  remainingRolls,
  scoreRolls,
} from './discRolls'
import { mayUseDisc } from './eligibility'
import { setsInBuilds } from './filters'
import { discStats, readStats } from './request'

/** The search filters that decide which discs are upgrade candidates. */
export type UpgradeFilters = Pick<
  OptConfig,
  | 'useEquipped'
  | 'slot4'
  | 'slot5'
  | 'slot6'
  | 'setFilter2'
  | 'setFilter4'
  | 'allowRainbow'
>

/**
 * The discs that could replace one that `characterKey` wears. They follow the
 * rules of that Agent's search, except for its level range, which leaves out
 * unfinished discs by default. A finished disc that the Agent already wears is
 * no upgrade, but an unfinished one can be levelled further.
 * @param keepsGear See `getEligibleEquipment`
 */
export function getUpgradeDiscs(
  characterKey: CharacterKey,
  keepsGear: readonly CharacterKey[],
  filters: UpgradeFilters,
  discs: readonly ICachedDisc[]
): ICachedDisc[] {
  const sets = setsInBuilds(filters)
  return discs.filter(
    (disc) =>
      sets.has(disc.setKey) &&
      !(disc.location === characterKey && isMaxLevel(disc)) &&
      mayUseDisc(characterKey, keepsGear, filters, disc)
  )
}

/** The build that discs are swapped into, one at a time. */
export type UpgradeSetup = {
  characterKey: CharacterKey
  /** For the equipped build, with the sheets of its W-Engine loaded. */
  calc: Calculator
  /** The hits whose total by their counts is compared, as for a search */
  target: readonly TargetFrame[]
  wengine: ICachedWengine | undefined
  equipped: Partial<Record<DiscSlotKey, ICachedDisc>>
}

/** The target's value with the finished disc in place of the equipped one. */
export type Upgrade = RollResult & {
  disc: ICachedDisc
  /** The disc it replaces, or nothing if the slot is empty. */
  equipped: ICachedDisc | undefined
  /** The target's value with the equipped build, as it is now. */
  current: number
}

// A single swap can only complete a set the Agent already wears.
function upgradeSets(equipped: UpgradeSetup['equipped']) {
  const worn = new Set(allDiscSlotKeys.map((slot) => equipped[slot]?.setKey))
  return allDiscSetKeys.filter((key) => worn.has(key))
}

/**
 * Prepares an Agent's target once, as a search does, so that it can be scored
 * for many discs without a new calculator for each result.
 */
export function createSlotEvaluator(
  { characterKey, calc, target, wengine, equipped }: UpgradeSetup,
  statFilters: StatFilter[]
) {
  const { nodes, minimum } = buildDetachedSolverBase(
    {
      characterKey,
      calc,
      frames: target,
      statFilters: statFilters.filter(({ disabled }) => !disabled),
      discSets: upgradeSets(equipped),
      setFilter2: [],
      setFilter4: [],
      wengines: wengine ? [wengine] : [],
    },
    true // Candidate selection and fixed-build set checks run outside the formula.
  )
  const reads = readStats(nodes)
  const stats = (disc: DiscStats | undefined) =>
    disc ? discStats(disc, reads) : {}
  const build = allDiscSlotKeys.map((slot) => stats(equipped[slot]))
  const fixed = build.map((slot) =>
    objMap(slot, (value) => ({ min: value, max: value }))
  )
  // Cover every rarity and roll distribution without infinite endpoints (0 * Infinity is NaN).
  const varying: Record<string, Range> = {}
  for (const key of reads)
    varying[key] = isDiscSetKey(key)
      ? { min: 0, max: 1, integer: true }
      : { min: 0, max: Number.MAX_SAFE_INTEGER }

  let equippedValue: number | undefined
  function compileSlot(index: number) {
    const ranges = [...fixed]
    ranges[index] = varying
    const folded = foldBranches(nodes, 'q', ranges)
    const evaluate = compile(folded, 'q', build.length)
    const slotReads = readStats(folded)
    const keys = [...slotReads]
    // Give the compiled formula the same keys in every slot, even for missing stats.
    const swapped = build.map((slot) =>
      objKeyMap(keys, (key) => slot[key] ?? 0)
    )
    equippedValue ??= evaluate(swapped)[0]
    const row = swapped[index]
    const score = (finished: DiscStats) => {
      for (const key of keys) row[key] = 0
      discStats(finished, slotReads, row)
      return evaluate(swapped)
    }
    return { current: equippedValue, score, minimum }
  }
  // Checking one disc across many Agents only needs one slot per Agent.
  const evaluators: ReturnType<typeof compileSlot>[] = []
  return (slot: DiscSlotKey) => {
    const index = allDiscSlotKeys.indexOf(slot)
    return (evaluators[index] ??= compileSlot(index))
  }
}

export function createDiscScorer(
  setup: UpgradeSetup
): (disc: ICachedDisc) => Upgrade {
  const slot = createSlotEvaluator(setup, [])
  return (disc) => {
    const { current, score } = slot(disc.slotKey)
    const result = scoreRolls(
      disc,
      remainingRolls(disc),
      (finished) => score(finished)[0],
      current
    )
    return { ...result, disc, equipped: setup.equipped[disc.slotKey], current }
  }
}

/** Longest that the page has to wait, except while the target is prepared. */
const stepMs = 8

/**
 * Checks the discs in small steps and gives the results of each step. The page
 * can work in between, also before the first one, so that quick edits don't
 * each prepare a target. Ends without a word once `signal` is aborted.
 */
export function findUpgrades(
  setup: UpgradeSetup,
  discs: readonly ICachedDisc[],
  signal: AbortSignal
): AsyncGenerator<Upgrade[]> {
  return scoreInBatches(setup, discs, signal, createDiscScorer)
}

export async function* scoreInBatches<T>(
  setup: UpgradeSetup,
  discs: readonly ICachedDisc[],
  signal: AbortSignal,
  prepare: (setup: UpgradeSetup) => (disc: ICachedDisc) => T
): AsyncGenerator<T[]> {
  const nextStep = async () => {
    if (!signal.aborted) await new Promise((resolve) => setTimeout(resolve))
    return !signal.aborted
  }
  if (!discs.length || !(await nextStep())) return
  await loadFormulaSheets([], [], [], upgradeSets(setup.equipped))
  if (signal.aborted) return
  const score = prepare(setup)
  let next = 0
  while (next < discs.length && (await nextStep())) {
    const end = performance.now() + stepMs
    const found: T[] = []
    do found.push(score(discs[next++]))
    while (next < discs.length && performance.now() < end)
    yield found
  }
}

/**
 * How much `value` adds to `current`, as a part of it, so that targets on
 * different scales compare. From 0 there is no such part, so it is `value`.
 */
export const relativeGain = (value: number, current: number) =>
  current ? (value - current) / Math.abs(current) : value

/** The value to expect, unless the odds are unknown, and the best possible one. */
function outcomes(upgrade: Upgrade): {
  expected: number | undefined
  best: number
} {
  switch (upgrade.kind) {
    case 'exact':
      return { expected: upgrade.value, best: upgrade.value }
    case 'rolled':
      return { expected: upgrade.average, best: upgrade.best }
    case 'unknown':
      return { expected: undefined, best: upgrade.best }
  }
}

/** Whether a disc can beat the equipped build, at least in its best case. */
export const canBeat = (upgrade: Upgrade) =>
  isBetter(outcomes(upgrade).best, upgrade.current)

/**
 * Sorts by average gain, largest first. A disc whose odds are unknown has none,
 * so those come last, by best case. Works across Agents.
 */
export function compareUpgrades(a: Upgrade, b: Upgrade) {
  const [x, y] = [outcomes(a), outcomes(b)]
  if (x.expected !== undefined && y.expected !== undefined)
    return (
      relativeGain(y.expected, b.current) - relativeGain(x.expected, a.current)
    )
  if (x.expected !== undefined) return -1
  if (y.expected !== undefined) return 1
  return relativeGain(y.best, b.current) - relativeGain(x.best, a.current)
}
