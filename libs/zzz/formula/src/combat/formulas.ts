import type {
  AnyNode,
  NumNode,
  ReRead,
  TagMapEntries,
} from '@zenless-companion/pando/engine'
import {
  type AttributeKey,
  allDiscSetKeys,
  allWengineKeys,
  type CharacterKey,
  isCharacterKey,
  isDiscSetKey,
  isWengineKey,
} from '@zenless-companion/zzz/consts'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import type { Calculator } from '../calculator'
import { getConditional, sheetConditionals } from '../conditionalUtil'
import { contaminatedAttributes } from '../data/common/anomaly'
import {
  squadAnomalyDuration,
  squadWindsweptDuration,
} from '../data/common/vortexTiming'
import { conditionalEntries, isSheet, own, type Sheet } from '../data/util'
import { isDamageRef, lookupFormulaRef } from '../formulaRef'
import type { FormulaRef } from '../persistence'
import {
  anomalyStrength,
  disorderBonus,
  isDisorder,
  type RowInputs,
  rowCompiler,
  rowReader,
} from './compiledRows'
import { discRules, enemyRules, wengineRules } from './effectRules'
import { isEmbermarkInput } from './embermark'
import type { SquadAnomalies } from './enemy'
import { kitResources } from './kitResources'
import { kitRules, ruleFor } from './kitRules'
import {
  type Dealt,
  isSparkles,
  isTintedCyclone,
  kitReactions,
} from './reactions'
import {
  type AnomalyStrength,
  type CombatEffect,
  type CombatHit,
  type CombatResult,
  type CombatSetting,
  type CombatState,
  type CombatTrial,
  type HitResult,
  replayCombat,
} from './replay'
import type { OwnedRule } from './timeEffects'

type Entries = TagMapEntries<AnyNode | ReRead>

/** A setting that stays as it was saved for the whole replay */
export type HeldCondition = {
  src: CharacterKey
  sheet: Sheet
  condition: string
  value: number
}

/**
 * A setting of a member's kit or worn gear, or of an Anomaly on the enemy, with
 * the rule that times it
 */
export type OwnedCondition = Omit<OwnedRule, 'rule'> & {
  rule?: OwnedRule['rule']
}

export const conditionId = ({
  actor,
  sheet = actor,
  condition,
}: Pick<CombatEffect, 'actor' | 'sheet' | 'condition'>) =>
  `${actor}:${sheet}:${condition}`

/** @param least A hit can turn a list off for itself with 0 */
function validateSetting(
  { actor, sheet, condition, value }: CombatSetting,
  least = 1
) {
  if (
    sheet &&
    sheet !== actor &&
    sheet !== 'anomaly' &&
    !isWengineKey(sheet) &&
    !isDiscSetKey(sheet)
  )
    throw new Error(
      `Only Anomalies and the actor's kit and gear can be timed: ${sheet}`
    )
  const rule = getConditional(sheet ?? actor, condition)
  if (!rule) throw new Error(`Unknown condition: ${condition}`)
  if (
    !Number.isFinite(value) ||
    (rule.type === 'bool' && value !== 1) ||
    (rule.type === 'list' &&
      (!Number.isInteger(value) ||
        value < least ||
        value > rule.list.length)) ||
    (rule.type === 'num' &&
      ((rule.int_only && !Number.isInteger(value)) ||
        value < (rule.min ?? Number.NEGATIVE_INFINITY) ||
        value > (rule.max ?? Number.POSITIVE_INFINITY)))
  )
    throw new Error(`Invalid value for ${condition}`)
}

const settingKey = (setting: CombatSetting) =>
  `${conditionId(setting)}=${setting.value}`

/**
 * These decide which attribute and whose stats a row reads, so a compiled row
 * can't leave them open. They have few values.
 */
const isChoice = ({
  sheet,
  condition,
}: Pick<CombatSetting, 'sheet' | 'condition'>) =>
  (sheet === 'anomaly' &&
    (condition === 'enemyAnomaly' || condition === 'enemyAnomalyBuilder')) ||
  copiers.some((c) => c.sheet === sheet && c.condition === condition)
/** Rows that copy an attribute, and the effect that decides which one */
const copiers: readonly {
  isRow: (formula: FormulaRef) => boolean
  sheet: Sheet
  condition: string
  /** By value of the effect, from 1 on. Without it, the row does nothing. */
  attributes?: readonly AttributeKey[]
}[] = [
  { isRow: isSparkles, sheet: 'Yuzuha', condition: 'flavorMatch' },
  {
    isRow: isTintedCyclone,
    sheet: 'Velina',
    condition: 'chromaticTint',
    attributes: contaminatedAttributes,
  },
]
const copierOf = (formula: FormulaRef) =>
  copiers.find(({ isRow }) => isRow(formula))

/** The settings that hits bring along, by condition */
function settingsOf({ events }: CombatTrial) {
  const found = new Map<string, CombatSetting>()
  const values = new Set<string>()
  for (const event of events)
    if (event.type === 'hit')
      for (const setting of event.settings ?? []) {
        const id = conditionId(setting)
        const value = settingKey(setting)
        if (values.has(value)) continue
        validateSetting(setting, 0)
        values.add(value)
        found.set(id, setting)
      }
  return found
}

function hitReader(calc: Calculator, owner: CharacterKey) {
  const view = calc.withTag({ src: owner, dst: owner, preset: 'preset0' })
  const read = rowReader(calc, owner)
  return (formula: FormulaRef): HitResult => {
    const row = read(formula)
    if (!row)
      throw new Error(
        `Damage formula unavailable for ${owner}: ${formula.name}`
      )
    const { damage, attribute, daze, buildup, strength } = row
    return {
      damage: view.compute(damage).val,
      attribute,
      daze: daze && view.compute(daze).val,
      buildup: buildup && view.compute(buildup).val,
      ...(strength && {
        strength: strength.map((stat) => view.compute(stat).val),
      }),
    }
  }
}

type StateReader = {
  hit: (owner: CharacterKey, formula: FormulaRef) => HitResult
  enerRegen: (owner: CharacterKey) => number
  disorderBonus: (owner: CharacterKey, attribute: string | undefined) => number
  strength: (owner: CharacterKey) => AnomalyStrength
}
type OwnerReaders = {
  calc: Calculator
  byOwner: Map<CharacterKey, ReturnType<typeof hitReader>>
}
const maxCalculators = 40
const stunInput = 'stunned'
const elapsedInput = (owner: CharacterKey) => `${owner}:elapsed`

/**
 * Prepare a squad for one or more replays. Each starts with fresh combat state.
 * They share calculators, since timing trials revisit the same few states.
 */
export function squadReplayer(
  entries: Entries,
  makeCalculator: (entries: Entries) => Calculator
) {
  const members: CharacterKey[] = []
  for (const { tag } of entries)
    if (tag['et'] === 'target' && isCharacterKey(tag['dst']))
      members.push(tag['dst'])
  for (const key of members)
    if (
      !entries.some(
        ({ tag, value }) =>
          tag['src'] === key &&
          tag['qt'] === 'char' &&
          tag['q'] === 'key' &&
          value.op === 'const' &&
          value.ex === key
      )
    )
      throw new Error(`Missing build for ${key}`)

  const states = new Map<string, StateReader>()
  /** The most recent ones. They take far more memory than their results. */
  const calculators = new Map<string, OwnerReaders>()

  /** Every result of one combat state. It is worked out only once. */
  function stateReader(key: string, stateEntries: () => Entries): StateReader {
    function readers(owner: CharacterKey) {
      const recent = calculators.get(key)
      calculators.delete(key)
      const { calc, byOwner } = recent ?? {
        calc: makeCalculator(stateEntries()),
        byOwner: new Map(),
      }
      calculators.set(key, { calc, byOwner })
      if (calculators.size > maxCalculators)
        calculators.delete(calculators.keys().next().value!)
      const read = byOwner.get(owner) ?? hitReader(calc, owner)
      byOwner.set(owner, read)
      return { calc, read }
    }
    const hits = new Map<CharacterKey, Map<FormulaRef, HitResult>>()
    const stats = new Map<string, number[]>()
    function statsOf(owner: CharacterKey, id: string, nodes: () => NumNode[]) {
      const key = `${owner}:${id}`
      const known = stats.get(key)
      if (known) return known
      const view = readers(owner).calc.withTag({
        src: owner,
        dst: owner,
        preset: 'preset0',
      })
      const values = nodes().map((node) => view.compute(node).val)
      stats.set(key, values)
      return values
    }
    return {
      hit(owner, formula) {
        const known = hits.get(owner) ?? new Map<FormulaRef, HitResult>()
        hits.set(owner, known)
        const result = known.get(formula) ?? readers(owner).read(formula)
        known.set(formula, result)
        return result
      },
      enerRegen: (owner) =>
        statsOf(owner, 'enerRegen', () => [own.final.enerRegen])[0],
      disorderBonus: (owner, attribute) =>
        statsOf(owner, `disorder_${attribute}`, () => [
          disorderBonus(attribute),
        ])[0],
      strength: (owner) =>
        statsOf(owner, 'strength', () => anomalyStrength(owner)),
    }
  }

  const rowsOf = (makeEntries: () => Entries) => {
    let calc: Calculator | undefined
    const readers = new Map<CharacterKey, ReturnType<typeof rowReader>>()
    return (owner: CharacterKey, formula: FormulaRef) => {
      calc ??= makeCalculator(makeEntries())
      const read = readers.get(owner) ?? rowReader(calc, owner)
      readers.set(owner, read)
      return read(formula) !== undefined
    }
  }
  const hasSaved = rowsOf(() => entries)
  /** The states of kits that a rotation switches on, such as Jane's Passion */
  const kitStatesOn = () =>
    conditions().flatMap(({ actor, sheet, condition, rule }) =>
      rule &&
      sheet === actor &&
      getConditional(sheet, condition)?.type === 'bool'
        ? [{ actor, condition, value: 1 }]
        : []
    )
  const hasTimed = rowsOf(() => [
    ...entries,
    ...kitStatesOn().map(settingEntries),
    ...members.flatMap((actor) =>
      copiers.flatMap(({ sheet, condition, attributes }) =>
        attributes && sheet === actor
          ? [settingEntries({ actor, condition, value: 1 })]
          : []
      )
    ),
  ])
  const hasUntimed = rowsOf(() => {
    const timed = new Set(
      conditions().flatMap((c) => (c.rule ? [conditionId(c)] : []))
    )
    return entries.filter(
      ({ tag: { qt, q, src, sheet, dst } }) =>
        qt !== 'cond' || dst != null || !timed.has(`${src}:${sheet}:${q}`)
    )
  })
  /**
   * Whether the build of a member has this row, with its saved settings or while
   * the effects of its kit are on
   */
  const available = (owner: CharacterKey, formula: FormulaRef) =>
    hasSaved(owner, formula) || hasTimed(owner, formula)
  /**
   * What a hit has to bring along while every timed effect is off. Jane's
   * Onslaught, for example, only exists in Passion.
   */
  const needs = (owner: CharacterKey, formula: FormulaRef): CombatSetting[] =>
    hasUntimed(owner, formula) || copierOf(formula)?.attributes
      ? []
      : kitStatesOn().filter(({ actor }) => actor === owner)

  /** By the settings that a replay controls. Trials of one squad share them. */
  const compilers = new Map<string, ReturnType<typeof rowCompiler>>()

  const settingEntries = ({
    actor,
    sheet = actor,
    condition,
    value,
  }: CombatSetting) => conditionalEntries(sheet, actor, null)(condition, value)

  let onEnemy: SquadAnomalies | undefined
  /** What the squad's builds do to the Anomalies on the enemy */
  function anomalies(): SquadAnomalies {
    if (onEnemy) return onEnemy
    // Jane's Gnawed and Windswept come with the Anomalies in question.
    const always = members.flatMap((actor) => [
      settingEntries({
        actor,
        sheet: 'anomaly',
        condition: 'windswept',
        value: 1,
      }),
      ...(actor === 'Jane'
        ? [settingEntries({ actor, condition: 'gnawed', value: 1 })]
        : []),
    ])
    const calc = makeCalculator([...entries, ...always])
    const view = (key: CharacterKey) =>
      calc.withTag({ src: key, dst: key, preset: 'preset0' })
    const mindscapes = new Map(
      members.map((key) => [key, view(key).compute(own.char.mindscape).val])
    )
    const squad = members.map((key) => ({
      key,
      mindscape: mindscapes.get(key)!,
    }))
    const lasts = new Map<string, number>()
    const deals = new Map<string, boolean>()
    onEnemy = {
      mindscapes,
      lasts(gauge, by) {
        const id = `${gauge}:${by}`
        const known = lasts.get(id)
        if (known !== undefined) return known
        const seconds =
          gauge === 'wind'
            ? squadWindsweptDuration
            : squadAnomalyDuration(gauge)
        const ms = view(by).compute(seconds).val * 1000
        lasts.set(id, ms)
        return ms
      },
      deals({ owner, formula, settings = [] }: Dealt) {
        const id = JSON.stringify([
          owner,
          formula.sheet,
          formula.name,
          settings,
        ])
        const known = deals.get(id)
        if (known !== undefined) return known
        const with_ = settings.length
          ? makeCalculator([
              ...entries,
              ...always,
              ...settings.map(settingEntries),
            ])
          : calc
        const found = rowReader(with_, owner)(formula) !== undefined
        deals.set(id, found)
        return found
      },
      reactions: members.flatMap((actor) =>
        (kitReactions[actor] ?? [])
          .filter(({ mindscape = 0, untilMindscape = 7 }) => {
            const has = mindscapes.get(actor)!
            return has >= mindscape && has < untilMindscape
          })
          .map((reaction) => ({ actor, reaction }))
      ),
      rewards: squad.flatMap((member) =>
        kitResources(member, squad).rewards.map((reward) => ({
          owner: member.key,
          reward,
        }))
      ),
    }
    return onEnemy
  }

  let owned: OwnedCondition[] | undefined
  /** Everything that the squad's kits, gear and Anomalies can switch on */
  function conditions() {
    if (owned) return owned
    const calc = makeCalculator(entries)
    const viewOf = (actor: CharacterKey) =>
      calc.withTag({ src: actor, dst: actor, preset: 'preset0' })
    const levels = (actor: CharacterKey) => ({
      mindscape: viewOf(actor).compute(own.char.mindscape).val,
      potential: viewOf(actor).compute(own.char.potential).val,
    })
    owned = members.flatMap((actor) => {
      const view = viewOf(actor)
      const wears = (sheet: Sheet, count: number) =>
        view.compute(own.common.count.sheet(sheet)).val >= count
      const level = levels(actor)
      return [
        { sheet: actor, rules: kitRules[actor] },
        ...allWengineKeys
          .filter((key) => wears(key, 1))
          .map((sheet) => ({ sheet, rules: wengineRules[sheet] })),
        ...allDiscSetKeys
          .filter((key) => wears(key, 4))
          .map((sheet) => ({ sheet, rules: discRules[sheet] })),
      ].flatMap(({ sheet, rules }) =>
        sheetConditionals(sheet)
          .filter((condition) => !isEmbermarkInput(sheet, condition))
          .map((condition) => ({
            actor,
            sheet,
            condition,
            ...level,
            rule: ruleFor(actor, rules?.[condition]),
          }))
      )
    })
    // These settings belong to the enemy, so one member is enough for each.
    for (const { condition, attribute, rule } of enemyRules) {
      const actor = members.find(
        (key) => getCharacterMeta(key).attribute === attribute
      )
      if (actor)
        owned.push({
          actor,
          sheet: 'anomaly',
          condition,
          ...levels(actor),
          rule,
        })
    }
    return owned
  }

  /** @param timed Conditions that start switched off, even if nothing times them */
  function replay(
    trial: CombatTrial,
    timed: readonly Pick<OwnedCondition, 'actor' | 'sheet' | 'condition'>[] = []
  ): CombatResult & { held: HeldCondition[] } {
    // A timed control belongs to the replay for the whole trial. A saved toggle
    // must not turn it back on before application or after expiry.
    const controlled = new Set([
      ...timed.map(conditionId),
      ...trial.events.flatMap((e) =>
        e.type === 'effect' && e.atMs < trial.durationMs ? [conditionId(e)] : []
      ),
      ...settingsOf(trial).keys(),
    ])
    // Disorders bring their own time.
    const timesDisorder = trial.events.some(
      (e) => e.type === 'hit' && e.elapsedMs !== undefined
    )
    const held: HeldCondition[] = []
    const fixed = entries.filter(({ tag, value }) => {
      const { qt, q, src, sheet, dst, preset } = tag
      if (qt !== 'cond') return true
      if (sheet === 'enemy' && q === 'isStunned') return false
      if (timesDisorder && sheet === 'anomaly' && q === 'anomTimePassed')
        return false
      if (dst == null && controlled.has(`${src}:${sheet}:${q}`)) return false
      if (
        value.op === 'const' &&
        value.ex &&
        isCharacterKey(src) &&
        sheet &&
        isSheet(sheet) &&
        q &&
        (preset == null || preset === 'preset0')
      )
        held.push({ src, sheet, condition: q, value: Number(value.ex) })
      return true
    })
    const scope = [timesDisorder, ...[...controlled].sort()].join()

    // A setting for one recipient can't become an input. Nothing here times one.
    const targeted = entries.some(
      ({ tag: { qt, q, src, sheet, dst } }) =>
        qt === 'cond' && dst != null && controlled.has(`${src}:${sheet}:${q}`)
    )
    function compilerFor(
      { settings = [] }: Pick<CombatHit, 'settings'>,
      choice?: CombatSetting
    ) {
      if (targeted) return undefined
      const chosen = [...settings.filter(isChoice), ...(choice ? [choice] : [])]
      const key = [scope, ...chosen.map(settingKey)].join()
      const known = compilers.get(key)
      if (known) return known
      const compiler = rowCompiler(
        makeCalculator([...fixed, ...chosen.map(settingEntries)]),
        ({ qt, q, src, sheet }) => {
          if (qt !== 'cond') return undefined
          if (sheet === 'enemy' && q === 'isStunned') return stunInput
          if (timesDisorder && sheet === 'anomaly' && q === 'anomTimePassed')
            return elapsedInput(src as CharacterKey)
          if (isChoice({ sheet: sheet as Sheet, condition: q! }))
            return undefined
          const id = `${src}:${sheet}:${q}`
          return controlled.has(id) ? id : undefined
        }
      )
      compilers.set(key, compiler)
      return compiler
    }
    /** What decides the attribute of a row, if the effect does */
    const choiceFrom = (
      copier: ReturnType<typeof copierOf>,
      { actor, sheet = actor, condition, value }: CombatSetting
    ): CombatSetting[] =>
      copier?.sheet === sheet && copier.condition === condition
        ? [{ actor, condition, value }]
        : []
    const choices = new Map(
      copiers.map((copier) => [
        copier,
        [
          ...new Map(
            trial.events.flatMap((e) =>
              e.type === 'effect'
                ? choiceFrom(copier, e).map((c) => [c.value, c])
                : []
            )
          ).values(),
        ],
      ])
    )
    const toPrepare = new Map<ReturnType<typeof compilerFor>, CombatHit[]>()
    for (const event of trial.events) {
      if (
        event.type !== 'hit' ||
        event.stored !== undefined ||
        !members.includes(event.owner) ||
        !lookupFormulaRef(event.formula) ||
        !isDamageRef(event.formula)
      )
        continue
      const copier = copierOf(event.formula)
      for (const choice of [
        undefined,
        ...((copier && choices.get(copier)) ?? []),
      ]) {
        const compiler = compilerFor(event, choice)
        const hits = toPrepare.get(compiler)
        if (hits) hits.push(event)
        else toPrepare.set(compiler, [event])
      }
    }
    for (const [compiler, hits] of toPrepare) compiler?.prepare(hits)
    const plainCompiler = compilerFor({})
    const personal = new WeakMap<CombatState, Map<CharacterKey, CombatState>>()
    /** The state without the effects that only other members have */
    function stateFor(state: CombatState, member: CharacterKey) {
      if (!state.effects.some((e) => e.onlyFor)) return state
      const states = personal.get(state) ?? new Map<CharacterKey, CombatState>()
      personal.set(state, states)
      const known = states.get(member) ?? {
        ...state,
        effects: state.effects.filter(
          ({ onlyFor = member }) => onlyFor === member
        ),
      }
      states.set(member, known)
      return known
    }
    const inputs = new WeakMap<CombatState, RowInputs>()
    const inputIds = new WeakMap<CombatEffect, string>()
    function inputsOf(state: CombatState) {
      const known = inputs.get(state)
      if (known) return known
      const found: RowInputs = { [stunInput]: Number(state.stunned) }
      for (const effect of state.effects) {
        const id = inputIds.get(effect) ?? conditionId(effect)
        inputIds.set(effect, id)
        found[id] = effect.value
      }
      inputs.set(state, found)
      return found
    }

    const seen = new WeakMap<CombatState, StateReader>()
    function reader(state: CombatState) {
      const read = seen.get(state) ?? readerOf(state)
      seen.set(state, read)
      return read
    }
    /** @param hit One that brings its own settings or time */
    function readerOf({ stunned, effects }: CombatState, hit?: CombatHit) {
      const { settings = [] } = hit ?? {}
      const own = new Set(settings.map(conditionId))
      const timed = [
        ...effects.filter((effect) => !own.has(conditionId(effect))),
        ...settings,
      ].map((setting) => ({
        key: settingKey(setting),
        entries: () => settingEntries(setting),
      }))
      if (hit?.elapsedMs !== undefined) {
        const { owner, elapsedMs } = hit
        timed.push({
          key: `${owner}:elapsed=${elapsedMs}`,
          entries: () =>
            conditionalEntries(
              'anomaly',
              owner,
              null
            )('anomTimePassed', elapsedMs / 1000),
        })
      }
      timed.sort((a, b) => (a.key < b.key ? -1 : 1))
      const key = JSON.stringify([scope, stunned, ...timed.map((e) => e.key)])
      const read =
        states.get(key) ??
        stateReader(key, () => [
          ...fixed,
          ...members.map((key) =>
            conditionalEntries('enemy', key, null)('isStunned', Number(stunned))
          ),
          ...timed.map((e) => e.entries()),
        ])
      states.set(key, read)
      return read
    }

    const result = replayCombat(members, trial, {
      validateEffect: (effect) => validateSetting(effect),
      evaluate: (hit, state) => {
        const { owner, formula, elapsedMs, settings, built, stored } = hit
        if (stored !== undefined) return { damage: stored }
        const { creditTo = owner } = hit
        const isPlain = elapsedMs === undefined && !settings?.length
        const inputsFor = (member: CharacterKey) => {
          const known = inputsOf(stateFor(state, member))
          if (isPlain) return known
          const inputs = { ...known }
          if (elapsedMs !== undefined)
            inputs[elapsedInput(owner)] = elapsedMs / 1000
          for (const setting of settings ?? [])
            inputs[conditionId(setting)] = setting.value
          return inputs
        }
        const copier = copierOf(formula)
        const [choice] = copier
          ? state.effects.flatMap((effect) => choiceFrom(copier, effect))
          : []
        if (copier?.attributes && !choice) return { damage: 0 }
        const compiler = compilerFor(hit, choice)
        const readFor = (member: CharacterKey) => {
          const own = stateFor(state, member)
          return isPlain ? reader(own) : readerOf(own, hit)
        }
        const read =
          compiler?.hit(owner, formula, inputsFor(owner)) ??
          readFor(owner).hit(owner, formula)
        const copied = choice && copier?.attributes?.[choice.value - 1]
        const result = copied ? { ...read, attribute: copied } : read
        const strengthOf = (key: CharacterKey) =>
          compiler?.strength(key, inputsFor(key)) ?? readFor(key).strength(key)
        let { damage } = result
        if (built) {
          const now = strengthOf(built.by)
          built.strength.forEach((value, i) => {
            damage *= value / now[i]
          })
        }
        if (creditTo === owner || !isDisorder(formula))
          return { ...result, damage }
        // The Anomaly brings the stats of whoever built it up. Bonuses to
        // Disorder DMG are those of the Agent who causes the Disorder.
        const bonus = (key: CharacterKey) =>
          compiler?.disorderBonus(key, result.attribute, inputsFor(key)) ??
          readFor(key).disorderBonus(key, result.attribute)
        return {
          ...result,
          damage: (damage * bonus(creditTo)) / bonus(owner),
        }
      },
      enerRegen: (owner, state) => {
        const own = stateFor(state, owner)
        return (
          plainCompiler?.enerRegen(owner, inputsOf(own)) ??
          reader(own).enerRegen(owner)
        )
      },
    })
    return { ...result, held }
  }
  return { members, available, needs, conditions, anomalies, replay }
}
