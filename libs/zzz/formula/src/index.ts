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
  isCharacterKey,
  isDiscSetKey,
  isWengineKey,
} from '@zenless-companion/zzz/consts'
import { Calculator } from './calculator'
import type { AgentActions } from './combat/agentActions'
import { availableActions } from './combat/availableActions'
import {
  compareRotation,
  type RotationResult,
  replayRotation,
} from './combat/compare'
import { rowOfBuild } from './combat/damageRef'
import { discRules, enemyRules, wengineRules } from './combat/effectRules'
import { effectTimeline } from './combat/effectTimeline'
import { isEmbermarkInput } from './combat/embermark'
import { dazeLevels } from './combat/enemy'
import { squadReplayer } from './combat/formulas'
import {
  type GenerateOptions,
  generateRotation,
  searchRotation,
} from './combat/generateRotation'
import { kitRules, ruleFor } from './combat/kitRules'
import type { CombatTrial } from './combat/replay'
import type { Rotation } from './combat/rotation'
import { compileKeys } from './data/compile'
import { compiledSheets } from './data/runtime'

import type { Sheet, Tag } from './data/util'
import {
  type CandidateEquipment,
  candidateEquipmentEntries,
  withMember,
} from './util'

export { bangbooReach } from './bangbooReach'
export { Calculator } from './calculator'
export type {
  AgentActions,
  RecordedAction,
  RecordedHit,
  SquadRotation,
  SquadRotationSpec,
} from './combat/agentActions'
export {
  actionKind,
  loadAgentActions,
  squadRotation,
} from './combat/agentActions'
export {
  type AttackingBangboo,
  attackingBangboos,
  bangbooAttacks,
} from './combat/bangboo'
export type {
  Change,
  RotationComparison,
  RotationResult,
  ScheduleShift,
  TimingCheck,
} from './combat/compare'
export type { TimedEffect } from './combat/effectTimeline'
export { type Enemy, recordedEnemy } from './combat/enemy'
export type { HeldCondition } from './combat/formulas'
export type {
  GeneratedRotation,
  GenerateOptions,
  SearchProgress,
} from './combat/generateRotation'
export type { NotSimulated } from './combat/notSimulated'
export type { Plan, PlannedVisit, WalkedVisit } from './combat/planWalker'
export type {
  CombatEffect,
  CombatEvent,
  CombatHit,
  CombatRecord,
  CombatResource,
  CombatResult,
  CombatState,
  CombatTrial,
  Contribution,
  HitResult,
} from './combat/replay'
export type {
  Rotation,
  RotationAction,
  RotationStep,
  ScheduledEvent,
  Timing,
} from './combat/rotation'
export { anomalyWindows } from './combat/timeEffects'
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
  anomalyDmgAttribute,
  anomalySources,
  type ConsumedAnomaly,
  defaultEnemyAnomaly,
  enemyAnomalies,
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

const replayer = (calc: Calculator) =>
  squadReplayer(teamOf(calc), zzzCalculatorWithEntries)

/** Resolve a supplied combat history against an existing, fully built squad. */
export function replaySquadCombat(calc: Calculator, trial: CombatTrial) {
  return replayer(calc).replay(trial)
}

/**
 * Recorded actions that the build of a squad member has. Generated rotations
 * already leave out the others. Playing one by hand fails.
 */
export function availableAgentActions(
  calc: Calculator,
  key: CharacterKey,
  actions: AgentActions
) {
  const { available } = replayer(calc)
  return availableActions(actions, (formula) =>
    rowOfBuild(key, formula, available)
  )
}

/**
 * Whether a replay decides by itself when a condition is on
 * @param key The Agent who wears or owns it
 */
export function isTimedCondition(
  key: CharacterKey,
  sheet: Sheet,
  condition: string
): boolean {
  if (sheet === 'anomaly')
    return enemyRules.some((rule) => rule.condition === condition)
  if (isEmbermarkInput(sheet, condition)) return true
  const rules =
    (isWengineKey(sheet) && wengineRules[sheet]) ||
    (isDiscSetKey(sheet) && discRules[sheet]) ||
    (isCharacterKey(sheet) && kitRules[sheet])
  return !!ruleFor(key, (rules || undefined)?.[condition])
}

/** Play reusable actions in order with an existing, fully built squad. */
export function replaySquadRotation(calc: Calculator, rotation: Rotation) {
  return replayRotation(replayer(calc), rotation)
}

/**
 * Look for a strong rotation with an existing, fully built squad. Members come
 * in the order of the calculator. Takes about 20s to a minute per 100 tries, so
 * run it in a worker.
 */
export function generateSquadRotation(
  calc: Calculator,
  options: GenerateOptions
) {
  return generateRotation(replayer(calc), options)
}

/** The same search, which pauses after every try. See `searchRotation` */
export function searchSquadRotation(
  calc: Calculator,
  options: Omit<GenerateOptions, 'onProgress'>
) {
  return searchRotation(replayer(calc), options)
}

/** When the effects of kits and gear were on. See `effectTimeline` */
export function squadEffectTimeline(
  calc: Calculator,
  rotation: Rotation,
  result: RotationResult
) {
  return effectTimeline(replayer(calc), rotation, result)
}

/** How close the enemy was to a Stun. See `dazeLevels` */
export function squadDazeLevels(
  calc: Calculator,
  { enemy }: Rotation,
  { ledger }: RotationResult
) {
  return enemy ? dazeLevels(ledger, enemy, replayer(calc).anomalies()) : []
}

/**
 * How much the whole squad gains or loses when the same rotation is played with
 * a second build. Both calculators need the same members and enemy.
 */
export function compareSquadRotation(
  before: Calculator,
  after: Calculator,
  rotation: Rotation
) {
  return compareRotation(rotation, replayer(before), replayer(after))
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
