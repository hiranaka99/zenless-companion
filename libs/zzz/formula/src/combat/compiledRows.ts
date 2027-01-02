import {
  compile,
  detach,
  type NumNode,
  prod,
  tag,
} from '@zenless-companion/pando/engine'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import type { Calculator } from '../calculator'
import { buildupApMult } from '../data/common/dmg'
import { own, type Tag } from '../data/util'
import { isDamageRef, listingJoinId, lookupFormulaRef } from '../formulaRef'
import type { FormulaRef } from '../persistence'
import type { AnomalyStrength, HitResult } from './replay'

type RowRead = ReturnType<Calculator['listFormulas']>[number]
type RowReads = {
  damage: RowRead
  attribute?: string
  daze?: NumNode
  buildup?: RowRead
  strength?: NumNode[]
}

/**
 * The Daze Multiplier of a Disorder, for the Impact and Daze bonus of whoever
 * built its Anomaly up. All 768 outside Stuns in 60 recorded fights had it, also
 * Polarity Disorders, however little damage they deal. The logs split it into
 * 200% and a factor of 1.45 that they don't explain.
 * https://assets.analytics.moe/runs/run_1791916923534
 */
const disorderDaze = 2.9
export const isDisorder = ({ name }: FormulaRef) =>
  name.startsWith('disorderDmgInst_')
/**
 * Kafka's Lightning Surges and Polarity Disorders have it too, with her own
 * Impact: 1,003 of 1,003 outside Stuns in 30 recorded fights.
 */
const dealsDisorderDaze = (formula: FormulaRef) =>
  isDisorder(formula) ||
  (formula.sheet === 'Kafka' &&
    /_(lightningSurge|polarityDisorder)_dmg$/.test(formula.name))

/**
 * `AnomalyStrength` of an Agent. A hit adds the bonuses that only it has, such
 * as for one skill, except to DEF.
 */
export function anomalyStrength(owner: CharacterKey, hit?: Tag): NumNode[] {
  const attribute = hit?.attribute ?? getCharacterMeta(owner).attribute
  const anomaly: Tag = { attribute, damageType1: 'anomaly' }
  const { damageType1, damageType2, skillType1, name }: Tag = hit ?? anomaly
  const bonuses: Tag = {
    attribute,
    // Tags can't be undefined. Burnice's Afterburn has no damage type.
    ...(damageType1 && { damageType1 }),
    ...(damageType2 && { damageType2 }),
    ...(skillType1 && { skillType1 }),
    ...(name && { name }),
  }
  return [
    own.final.atk.withTag(bonuses),
    buildupApMult.withTag(bonuses),
    own.dmg.dmg_mult_.withTag(bonuses),
    own.dmg.def_mult_.withTag(anomaly),
  ]
}

/** What an Agent's bonuses to Disorder DMG of an attribute multiply it by */
export const disorderBonus = (attribute: string | undefined): NumNode =>
  own.dmg.buff_mult_.withTag({
    attribute: attribute as Tag['attribute'],
    damageType1: 'disorder',
  })

/** Reads an Agent's own numbers from their calculator, with the shared settings */
export const agentTag = (key: CharacterKey) =>
  ({ src: key, dst: key, preset: 'preset0' }) as const satisfies Tag

/** What to read for a damage row of a member, or undefined if they lack it */
export function rowReader(calc: Calculator, owner: CharacterKey) {
  const live = new Map(
    calc
      .withTag(agentTag(owner))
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
    const inst = dealsDisorderDaze(formula) && read('dazeBuildup', 'dazeInst')
    // Damage from outside the skill tables has rows of its own for these.
    const extra = (dim: string, end: string) =>
      read(dim) ?? read(dim, formula.name.replace(/_dmg$/, end))
    const buildup = extra('anomBuildup', '_anomBuildup')
    return (
      damage && {
        damage,
        attribute: damage.tag.attribute ?? undefined,
        daze: inst ? prod(disorderDaze, inst) : extra('dazeBuildup', '_daze'),
        buildup,
        ...(buildup && { strength: anomalyStrength(owner, damage.tag) }),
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
  const stats = new Map<string, (inputs: RowInputs) => number[]>()

  function open(nodes: readonly NumNode[], owner: CharacterKey) {
    return detach(
      nodes.map((node) => tag(node, agentTag(owner))),
      calc,
      (read) => {
        const q = inputOf(read as Tag)
        return q === undefined ? undefined : { q }
      }
    )
  }
  const fn = (nodes: ReturnType<typeof open>) => compile(nodes, 'q', 1)
  /** @param id Tells the stats of one Agent apart */
  function statsOf(
    owner: CharacterKey,
    id: string,
    nodes: () => NumNode[],
    inputs: RowInputs
  ) {
    const key = `${owner}:${id}`
    let compute = stats.get(key)
    if (!compute) {
      const compiled = fn(open(nodes(), owner))
      compute = (inputs) => compiled([inputs])
      stats.set(key, compute)
    }
    return compute(inputs)
  }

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
    const list = ({ damage, daze, buildup, strength = [] }: RowReads) =>
      [damage, daze, buildup, ...strength].filter((r) => r !== undefined)
    const nodes = open(
      found.flatMap(({ reads }) => list(reads)),
      owner
    )
    for (const { formula, reads } of found) {
      const { attribute, daze, buildup, strength } = reads
      const compute = fn(nodes.splice(0, list(reads).length))
      own.set(formula, (inputs) => {
        const values = compute([inputs])
        return {
          damage: values[0],
          attribute,
          daze: daze && values[1],
          buildup: buildup && values[daze ? 2 : 1],
          ...(strength && { strength: values.slice(-strength.length) }),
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
    enerRegen: (owner: CharacterKey, inputs: RowInputs) =>
      statsOf(owner, 'enerRegen', () => [own.final.enerRegen], inputs)[0],
    disorderBonus: (
      owner: CharacterKey,
      attribute: string | undefined,
      inputs: RowInputs
    ) =>
      statsOf(
        owner,
        `disorder_${attribute}`,
        () => [disorderBonus(attribute)],
        inputs
      )[0],
    strength: (owner: CharacterKey, inputs: RowInputs): AnomalyStrength =>
      statsOf(owner, 'strength', () => anomalyStrength(owner), inputs),
  }
}
