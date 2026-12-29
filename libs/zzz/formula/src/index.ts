import { indexFormulas, usedNames } from '@zenless-companion/game-opt/engine'
import type {
  AnyNode,
  ReRead,
  TagMapEntries,
} from '@zenless-companion/pando/engine'
import { constant, TagMapSubset } from '@zenless-companion/pando/engine'
import {
  type BangbooKey,
  type CharacterKey,
  isDiscSetKey,
  isWengineKey,
} from '@zenless-companion/zzz/consts'
import { Calculator } from './calculator'
import { compileKeys } from './data/compile'
import { compiledSheets } from './data/runtime'

import type { Tag } from './data/util'
import {
  type CandidateEquipment,
  candidateEquipmentEntries,
  withMember,
} from './util'

export { bangbooReach } from './bangbooReach'
export { Calculator } from './calculator'
export * from './conditionalUtil'
export { moveCombinedAbloomTarget } from './data/char/abloomSource'
export { ariaAbloomSelection } from './data/char/ariaAbloom'
export { ordinarySlots } from './data/char/ordinaryLuminize'
export { hitPartIndex } from './data/char/partDmg'
export { remielleFluxAttribute } from './data/char/remielleFlux'
export * from './data/char/remielleSpecialSources'
export * from './data/char/remielleVoidflares'
export { flavorMatchAttribute } from './data/char/yuzuhaFlavorMatch'
export {
  anomalySources,
  type ConsumedAnomaly,
  defaultEnemyAnomaly,
  squadEnemyAnomaly,
  squadWindswept,
} from './data/common/anomaly'
export {
  anomalyBuilders,
  enemyAnomalyBuilderKey,
} from './data/common/anomalyBuilder'
export {
  vortexChoices,
  vortexSelection,
  windContributorId,
} from './data/common/vortexAttribution'
export { squadWindsweptDuration } from './data/common/vortexTiming'
export {
  loadedSheetEntries,
  loadFormulaSheets,
  resetFormulaSheets,
} from './data/runtime'
export * from './data/util'
export { effectiveConditionals } from './effectiveConditionals'
export * from './formulaMeta'
export * from './formulaRef'
export * from './hit'
export { formulaCatalog } from './meta/formulaCatalog'
export { recommendedTarget } from './recommendedTarget'
export {
  registeredBuffEntryType,
  registeredBuffName,
} from './registeredBuff'
export { sheetLoader, teamSheetLoader } from './sheetLoader'
export * from './util'

// Tagged views share the same nodes. Keep their original dynamic inputs so a
// search can add candidate formulas without changing the displayed team.
const teams = new WeakMap<
  Calculator['nodes'],
  TagMapEntries<AnyNode | ReRead>
>()

function teamOf(calc: Calculator) {
  const team = teams.get(calc.nodes)
  if (!team) throw new Error('Expected a ZZZ team calculator')
  return team
}

/** The same squad without the effect of its Bangboo */
export function calculatorWithoutBangboo(calc: Calculator, key: BangbooKey) {
  const team = teamOf(calc)
  return zzzCalculatorWithEntries(
    // Leaves out only the entry that adds its sheet to the squad's stats.
    team.filter(
      ({ value }) => value.op !== 'reread' || value.tag['sheet'] !== key
    )
  ).withTag(calc.cache.tag)
}

/** Identity of the currently loaded formula sheets for detached Search results. */
export function formulaSheetIdentity(): object {
  return compiledSheets().keys
}

/** Replace the Geared Agent's equipment, keeping conditionals and teammates intact. */
export function calculatorForCandidates(
  calc: Calculator,
  src: CharacterKey,
  scope: CandidateEquipment
) {
  let withDiscStats = false
  const extras = teamOf(calc).filter(({ tag, value }) => {
    if (tag['src'] !== src) return true
    if (
      tag['et'] === 'own' &&
      (tag['qt'] === 'wengine' ||
        (tag['q'] === 'count' && isWengineKey(tag['sheet'])))
    )
      return false
    if (tag['sheet'] !== 'agg' || value.op !== 'reread') return true
    const sheet = value.tag['sheet']
    if (sheet === 'dyn') withDiscStats = true
    return sheet !== 'dyn' && !isWengineKey(sheet) && !isDiscSetKey(sheet)
  })
  extras.push(
    ...withMember(src, ...candidateEquipmentEntries(scope, withDiscStats))
  )
  return zzzCalculatorWithEntries(extras).withTag(calc.cache.tag)
}

export function zzzCalculatorWithValues(extras: TagMapEntries<number>) {
  return zzzCalculatorWithEntries(
    extras.map(({ tag, value }) => ({ tag, value: constant(value) }))
  )
}
export function zzzCalculatorWithEntries(
  extras: TagMapEntries<AnyNode | ReRead>
) {
  const compiled = compiledSheets()
  const { keys, values } = compiled
  const index = indexFormulas(keys, extras, values)
  const calc = new Calculator(keys, index)
  teams.set(calc.nodes, extras)
  return calc
}

/**
 * Create a Tag Map that allows looking up a value using a tag
 */
export function createTagMap<V>(values: Array<{ tag: Tag; value: V }>) {
  // Sheets load on demand, so an entry can name a formula that no loaded sheet
  // declares. An unregistered name would be filed as if the tag had none.
  for (const { tag } of values) if (tag.name) usedNames.add(tag.name)
  const keys = compileKeys(compiledSheets().keys)
  return new TagMapSubset(keys, values)
}
