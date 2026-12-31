import {
  compile,
  detach,
  type NumNode,
  prod,
  tag,
} from '@zenless-companion/pando/engine'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { Calculator } from '../calculator'
import { own, type Tag } from '../data/util'
import { isDamageRef, listingJoinId, lookupFormulaRef } from '../formulaRef'
import type { FormulaRef } from '../persistence'
import type { HitResult } from './replay'

type RowRead = ReturnType<Calculator['listFormulas']>[number]
type RowReads = {
  damage: RowRead
  attribute?: string
  daze?: NumNode
  buildup?: RowRead
}

/**
 * The Daze Multiplier of a Disorder, for the Impact and Daze bonus of whoever
 * built its Anomaly up. All 768 outside Stuns in 60 recorded fights had it, also
 * Polarity Disorders, however little damage they deal. The logs split it into
 * 200% and a factor of 1.45 that they don't explain.
 * https://assets.analytics.moe/runs/run_1791916923534
 */
const disorderDaze = 2.9
const isDisorder = ({ name }: FormulaRef) => name.startsWith('disorderDmgInst_')

const viewOf = (owner: CharacterKey) =>
  ({ src: owner, dst: owner, preset: 'preset0' }) as const

/** What to read for a damage row of a member, or undefined if they lack it */
export function rowReader(calc: Calculator, owner: CharacterKey) {
  const live = new Map(
    calc
      .withTag(viewOf(owner))
      .listFormulas(own.listing.formulas)
      .map((row) => [listingJoinId(row.tag), row])
  )
  return (formula: FormulaRef): RowReads | undefined => {
    const target = lookupFormulaRef(formula)
    if (!target || !isDamageRef(formula))
      throw new Error(`Unknown damage formula: ${formula.name}`)
    for (const k of ['attribute', 'damageType1', 'damageType2'] as const)
      if (target.ref[k] !== formula[k])
        throw new Error(`Unsupported formula overlay: ${k}`)

    function read(dim: string, name = formula.name) {
      const resolved = lookupFormulaRef({ ...formula, name, dim })
      if (!resolved) return undefined
      const { tag: known, entry } = resolved
      const row = live.get(listingJoinId(known))
      if (!row) return undefined
      // An Abloom source, for example, can inherit the listing member's attribute.
      return row.withTag(
        !known.attribute && !entry.overlays?.attribute && row.tag.attribute
          ? { ...known, attribute: row.tag.attribute }
          : known
      )
    }
    const damage = read(formula.dim)
    const inst = isDisorder(formula) && read('dazeBuildup', 'dazeInst')
    return (
      damage && {
        damage,
        attribute: damage.tag.attribute ?? undefined,
        daze: inst ? prod(disorderDaze, inst) : read('dazeBuildup'),
        // Burnice's Afterburn has its own row for the buildup.
        buildup:
          read('anomBuildup') ??
          read('anomBuildup', formula.name.replace(/_dmg$/, '_anomBuildup')),
      }
    )
  }
}

/** Values by input name. Missing ones are 0 */
export type RowInputs = Record<string, number>

type CompiledRow = (inputs: RowInputs) => HitResult

/**
 * Turn damage rows into plain functions of a few inputs, such as buffs that come
 * and go. A fight has thousands of buff combinations, and a calculator for each
 * takes far too long.
 * @param inputOf Names the reads that stay open
 */
export function rowCompiler(
  calc: Calculator,
  inputOf: (tag: Tag) => string | undefined
) {
  const rows = new Map<CharacterKey, Map<FormulaRef, CompiledRow | undefined>>()
  const readers = new Map<CharacterKey, ReturnType<typeof rowReader>>()
  const regen = new Map<CharacterKey, (inputs: RowInputs) => number>()

  function open(nodes: readonly NumNode[], owner: CharacterKey) {
    return detach(
      nodes.map((node) => tag(node, viewOf(owner))),
      calc,
      (read) => {
        const q = inputOf(read as Tag)
        return q === undefined ? undefined : { q }
      }
    )
  }
  const fn = (nodes: ReturnType<typeof open>) => compile(nodes, 'q', 1)

  /** Rows that depend on more than numbers stay undefined. */
  function add(owner: CharacterKey, formulas: readonly FormulaRef[]) {
    const own =
      rows.get(owner) ?? new Map<FormulaRef, CompiledRow | undefined>()
    rows.set(owner, own)
    const read = readers.get(owner) ?? rowReader(calc, owner)
    readers.set(owner, read)
    const found = formulas.flatMap((formula) => {
      const reads = read(formula)
      own.set(formula, undefined)
      return reads ? [{ formula, reads }] : []
    })
    const list = ({ damage, daze, buildup }: RowReads) =>
      [damage, daze, buildup].filter((r) => r !== undefined)
    const nodes = open(
      found.flatMap(({ reads }) => list(reads)),
      owner
    )
    for (const { formula, reads } of found) {
      const { attribute, daze, buildup } = reads
      const compute = fn(nodes.splice(0, list(reads).length))
      own.set(formula, (inputs) => {
        const values = compute([inputs])
        return {
          damage: values[0],
          attribute,
          daze: daze && values[1],
          buildup: buildup && values[daze ? 2 : 1],
        }
      })
    }
  }
  return {
    /** Working out many rows together is much faster. */
    prepare(hits: Iterable<{ owner: CharacterKey; formula: FormulaRef }>) {
      const missing = new Map<CharacterKey, Set<FormulaRef>>()
      for (const { owner, formula } of hits) {
        if (rows.get(owner)?.has(formula)) continue
        const own = missing.get(owner) ?? new Set()
        missing.set(owner, own.add(formula))
      }
      for (const [owner, formulas] of missing) add(owner, [...formulas])
    },
    hit(owner: CharacterKey, formula: FormulaRef, inputs: RowInputs) {
      return rows.get(owner)?.get(formula)?.(inputs)
    },
    enerRegen(owner: CharacterKey, inputs: RowInputs) {
      let compute = regen.get(owner)
      if (!compute) {
        const values = fn(open([own.final.enerRegen], owner))
        compute = (inputs) => values([inputs])[0]
        regen.set(owner, compute)
      }
      return compute(inputs)
    },
  }
}
