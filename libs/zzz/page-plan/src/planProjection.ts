import { toDecimal } from '@zenless-companion/common/util'
import { allSkillKeys, type CharacterKey } from '@zenless-companion/zzz/consts'
import {
  getMainCharacterKey,
  getTeamTarget,
  isEnemyStunned,
  type OptimizationGoal,
  StatFilterTagToTag,
} from '@zenless-companion/zzz/db'
import { Read } from '@zenless-companion/zzz/formula'
import {
  agentCalculator,
  agentValue,
  type CalculatorInputs,
  presetRows,
  resolveOptTarget,
  type SquadMember,
  squadInputs,
  targetValue,
} from '@zenless-companion/zzz/formula-ui'
import {
  getEligibleEquipment,
  LIMIT_TOLERANCE,
} from '@zenless-companion/zzz/solver'
import type { PlanView } from './usePlans'

/** Change only the geared member. The first member still owns the target. */
export function plannedInputs(
  goal: OptimizationGoal,
  geared: SquadMember,
  { teammates, squad }: Pick<CalculatorInputs, 'teammates' | 'squad'>,
  { plan, wengine, materials }: PlanView,
  protectedAgents: readonly CharacterKey[]
) {
  if (plan.wengine && !wengine) return { issue: 'noCopy' } as const
  const character = { ...geared.character }
  for (const key of ['level', 'core', ...allSkillKeys] as const)
    character[key] = Math.max(character[key], plan[key])
  if (plan.promotion > character.promotion) character.promotion = plan.promotion
  const next = { ...geared, character }
  let swap: CalculatorInputs | undefined
  let projectedWengine: PlanView['wengine']
  if (plan.wengine && wengine) {
    const copy = {
      ...wengine,
      level: Math.max(wengine.level, plan.wengine.level),
    }
    if (plan.wengine.modification > copy.modification)
      copy.modification = plan.wengine.modification
    if (copy.location !== goal.agent) {
      if (copy.location && protectedAgents.includes(copy.location))
        return { issue: 'protected' } as const
      if (copy.location && squad.members.includes(copy.location))
        return { issue: 'squad' } as const
      const eligible = (engine: typeof copy) =>
        getEligibleEquipment(
          goal.agent,
          [...squad.members, ...protectedAgents],
          goal.filters,
          [],
          [engine]
        ).wengines.length > 0
      if (!eligible(copy)) return { issue: 'excluded' } as const
      // An upgrade can bring the copy into the saved level range.
      if (materials.length && eligible(wengine))
        swap = squadInputs([{ ...geared, wengine }, ...teammates], squad)
    }
    next.wengine = copy
    projectedWengine = copy
  }
  return {
    inputs: squadInputs([next, ...teammates], squad),
    swap,
    projectedWengine,
  }
}

export function projectPlan(goal: OptimizationGoal, inputs: CalculatorInputs) {
  const { team, minimum } = goal
  const owner = getMainCharacterKey(team)
  const { hits, settings } = getTeamTarget(team)
  if (!hits.length || hits.length !== team.frames.length) return
  const calc = agentCalculator(inputs)
  const target = resolveOptTarget(
    owner,
    hits,
    isEnemyStunned(settings.conditionals, owner),
    presetRows(owner, calc)
  )
  if (!target.hits.every((hit) => hit.available)) return
  const value = targetValue(calc, owner, target)
  if (value === undefined || !Number.isFinite(value)) return
  const violations = goal.filters.statFilters.filter(
    ({ tag, disabled, value, isMax }) => {
      if (disabled) return false
      const stat = agentValue(
        calc,
        goal.agent,
        new Read(StatFilterTagToTag(tag), undefined)
      )
      const limit = toDecimal(value, tag.q)
      return (
        !Number.isFinite(stat) ||
        (isMax
          ? stat > limit + LIMIT_TOLERANCE
          : stat < limit - LIMIT_TOLERANCE)
      )
    }
  )
  return {
    inputs,
    target,
    value,
    violations,
    gap: Math.max(0, minimum - value),
    meets: value >= minimum && !violations.length,
  }
}
