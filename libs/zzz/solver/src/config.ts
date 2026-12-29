import type { Preset } from '@zenless-companion/game-opt/engine'
import type { NumTagFree } from '@zenless-companion/pando/engine'
import {
  constant,
  deduplicate,
  detach,
  max,
  prod,
  read,
  sum,
} from '@zenless-companion/pando/engine'
import type {
  CharacterKey,
  DiscSetKey,
  DiscSlotKey,
} from '@zenless-companion/zzz/consts'
import {
  allDiscSetKeys,
  allDiscSlotKeys,
  allWengineKeys,
} from '@zenless-companion/zzz/consts'
import type { StatFilter, StatFilterTag } from '@zenless-companion/zzz/db'
import {
  type ICachedDisc,
  type ICachedWengine,
  StatFilterTagToTag,
} from '@zenless-companion/zzz/db'
import {
  type Calculator,
  calculatorForCandidates,
  formulaSheetIdentity,
  loadFormulaSheets,
  Read,
  type Tag,
} from '@zenless-companion/zzz/formula'
import { setsInBuilds } from './filters'
import type { OptimizeRequest } from './request'
import { limitMinimum } from './tolerance'

/** One term of what a search maximizes. */
export type TargetFrame = {
  tag: Tag
  multiplier: number
  /**
   * Whose settings it reads, `preset0` by default. Frames with the same settings
   * should share a preset: then they share formulas, which is faster.
   */
  preset?: Preset
}

type FormulaInputs = {
  characterKey: CharacterKey
  calc: Calculator
  /** The score is the total of these, each times its multiplier. */
  frames: readonly TargetFrame[]
  /**
   * Terms of the score to also prepare one by one, see `hitNodes`. A missing
   * one adds nothing.
   */
  hitFrames?: readonly (TargetFrame | undefined)[]
  /** Decides between builds that score the same, see `createSecondRequest`. */
  secondStat?: StatFilterTag
  statFilters: Array<Omit<StatFilter, 'disabled'>>
  setFilter2: DiscSetKey[]
  setFilter4: DiscSetKey[]
  wengines: ICachedWengine[]
}

/** A search as it is asked for, before any of it is prepared. */
export type OptimizeRequestArgs = FormulaInputs & {
  allowRainbow: boolean
  discsBySlot: Record<DiscSlotKey, ICachedDisc[]>
  numWorkers: number
  numOfBuilds: number
}

type DiscSelection = Pick<
  OptimizeRequestArgs,
  'allowRainbow' | 'discsBySlot' | 'setFilter2' | 'setFilter4'
>

/** Two copies for one slot cannot activate a set together. */
function candidateDiscSets(args: DiscSelection) {
  const allowed = setsInBuilds(args)
  const firstSlot = new Map<DiscSetKey, DiscSlotKey>()
  const pairs = new Set<DiscSetKey>()
  for (const slot of allDiscSlotKeys)
    for (const { setKey } of args.discsBySlot[slot]) {
      const first = firstSlot.get(setKey)
      if (!first) firstSlot.set(setKey, slot)
      else if (first !== slot) pairs.add(setKey)
    }
  return allDiscSetKeys.filter((key) => pairs.has(key) && allowed.has(key))
}

/** Share the same set selection across scoring, limits and both Search passes. */
export async function loadSearchSheets<
  T extends DiscSelection & Pick<FormulaInputs, 'wengines'>,
>(args: T) {
  const discSets = candidateDiscSets(args)
  const keys = new Set(args.wengines.map(({ key }) => key))
  await loadFormulaSheets([], [...keys], [], discSets)
  return { ...args, discSets }
}

type DetachedSolverBase = {
  nodes: NumTagFree[]
  minimum: number[]
  /** What each of `hitFrames` adds to the score. The search itself has no use for it. */
  hitNodes?: NumTagFree[]
  /** The `secondStat`. The search for the best score has no use for it either. */
  secondNode?: NumTagFree
}

const discSetKeys = new Set<string>(allDiscSetKeys)

// A new calculator represents a new team, its equipment and conditionals.
// Keep only the latest formula per calculator. Filter arrays are re-created
// by database validation, even when saving a result leaves them unchanged.
const lastFormula = new WeakMap<
  Calculator,
  { key: string; sheets: object; base: DetachedSolverBase }
>()

export function buildDetachedSolverBase(
  args: FormulaInputs & (DiscSelection | { discSets: readonly DiscSetKey[] }),
  grouped: boolean
): DetachedSolverBase {
  const {
    characterKey,
    calc,
    frames,
    hitFrames,
    secondStat,
    statFilters,
    wengines,
    setFilter2,
    setFilter4,
  } = args
  const discSets = 'discSets' in args ? args.discSets : candidateDiscSets(args)
  const sheets = formulaSheetIdentity()
  const wengineKeys = new Set<string>(wengines.map(({ key }) => key))
  const keys = allWengineKeys.filter((key) => wengineKeys.has(key))
  const first = wengines[0]
  const fixed =
    first &&
    wengines.every(
      (w) =>
        w.key === first.key &&
        w.level === first.level &&
        w.modification === first.modification &&
        w.phase === first.phase
    )
      ? first
      : undefined
  const key = JSON.stringify([
    characterKey,
    keys,
    discSets,
    fixed && [fixed.key, fixed.level, fixed.modification, fixed.phase],
    frames,
    hitFrames,
    secondStat,
    statFilters,
    grouped ? null : [setFilter2, setFilter4],
  ])
  const cached = lastFormula.get(calc)
  if (cached?.key === key && cached.sheets === sheets) return cached.base

  const term = (frame: TargetFrame) =>
    prod(
      frame.multiplier,
      new Read(
        {
          src: characterKey,
          ...frame.tag,
        },
        undefined // undefined as 'infer'
      ).with('preset', frame.preset ?? 'preset0')
    )
  // only apply src as tag for stats, undefined as 'infer'
  const stat = (tag: StatFilterTag) =>
    new Read(
      { ...StatFilterTagToTag(tag), src: characterKey, preset: 'preset0' },
      undefined
    )
  const undetachedNodes = [
    // optimization target
    sum(...frames.map(term)),
    // stat filters. Invert max constraints for pruning
    ...statFilters.map(({ tag, isMax }) =>
      isMax ? prod(-1, stat(tag)) : stat(tag)
    ),
  ]

  // converts game-specific calc into a more general representation usable by solver.
  // This will be reused across any number of builds
  const search = calculatorForCandidates(calc, characterKey, {
    keys,
    fixed,
    discSets,
  })
  const dynamicTag = ({ src, et, sheet, qt, q, attribute }: Tag) => {
    if (src !== characterKey || et !== 'own') return undefined

    // Disc main stats and substats are initial stats on the dynamic sheet.
    if (sheet === 'dyn' && qt === 'initial')
      return { q: q === 'dmg_' ? `${attribute}_dmg_` : q! }

    // Only the candidate W-Engines can change during the search.
    if (
      q === 'count' &&
      sheet &&
      (discSetKeys.has(sheet) || (!fixed && wengineKeys.has(sheet)))
    )
      return { q: sheet }

    if (!fixed && qt === 'wengine' && q) return { q }

    return undefined
  }
  // Together, as the hits share nearly all of their formulas with the target.
  const detached = detach(
    [
      ...undetachedNodes,
      ...(hitFrames ?? []).map((frame) => (frame ? term(frame) : constant(0))),
      ...(secondStat ? [stat(secondStat)] : []),
    ],
    search,
    dynamicTag
  )
  const nodes = detached.slice(0, undetachedNodes.length)
  // Grouped allocations already enforce both set counts.
  if (!grouped)
    nodes.push(
      // filter2: if not empty, at least one >= 2
      setFilter2.length
        ? max(...setFilter2.map((q) => read({ q }, 'sum')))
        : constant(Number.POSITIVE_INFINITY),
      // filter4: if not empty, at least one >= 4
      setFilter4.length
        ? max(...setFilter4.map((q) => read({ q }, 'sum')))
        : constant(Number.POSITIVE_INFINITY)
    )

  const count = nodes.length
  const unique = deduplicate(
    [...nodes, ...detached.slice(undetachedNodes.length)],
    { preserveOrder: true }
  )
  const base = {
    nodes: unique.slice(0, count),
    ...(hitFrames && {
      hitNodes: unique.slice(count, count + hitFrames.length),
    }),
    ...(secondStat && { secondNode: unique.at(-1)! }),
    minimum: [
      Number.NEGATIVE_INFINITY, // opt-target itself is also used as a min constraint
      // Invert max constraints for pruning
      ...statFilters.map(limitMinimum),
      ...(grouped ? [] : [2, 4]),
    ],
  }
  lastFormula.set(calc, { key, sheets, base })
  return base
}

// Detach while the calculator is available. The worker needs only plain data,
// and can generate the (much larger) set of groups locally.
export function createOptimizeRequest(
  args: OptimizeRequestArgs
): OptimizeRequest {
  const {
    wengines,
    discsBySlot,
    setFilter2,
    setFilter4,
    allowRainbow,
    numWorkers,
    numOfBuilds,
  } = args
  const { nodes, minimum } = buildDetachedSolverBase(args, !allowRainbow)
  return {
    ty: 'init',
    nodes,
    minimum,
    wengines,
    discsBySlot,
    setFilter2,
    setFilter4,
    allowRainbow,
    numWorkers,
    numOfBuilds,
  }
}

/**
 * The search for the builds with the most of the `secondStat`, among those that
 * reach a score. The score takes the place of a limit, next to those that the
 * search for the best score has. Both use the same formulas.
 * @param score The least that a build must score
 * @param second The least it must have of the stat, if better builds are known
 */
export function createSecondRequest(
  args: OptimizeRequestArgs,
  score: number,
  second = Number.NEGATIVE_INFINITY
): OptimizeRequest {
  const request = createOptimizeRequest(args)
  const { secondNode } = buildDetachedSolverBase(args, !args.allowRainbow)
  const [scoreNode, ...nodes] = request.nodes
  const [_, ...minimum] = request.minimum
  return {
    ...request,
    nodes: [secondNode!, scoreNode, ...nodes],
    minimum: [second, score, ...minimum],
  }
}
