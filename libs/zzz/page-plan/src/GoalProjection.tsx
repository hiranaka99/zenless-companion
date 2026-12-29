import { getLevelString, statKeyTextMap } from '@zenless-companion/zzz/consts'
import type { OptimizationGoal } from '@zenless-companion/zzz/db'
import { useProtectedAgents, useWengine } from '@zenless-companion/zzz/db-ui'
import { isDamageRef } from '@zenless-companion/zzz/formula/persistence'
import {
  getTagLabel,
  loadCalculatorSheets,
  targetUnit,
  useBuildInputs,
} from '@zenless-companion/zzz/formula-ui'
import {
  getListFormat,
  getNumberFormat,
} from '@zenless-companion/zzz/i18n/formatters'
import { useContext, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { ProjectionContext } from './ProjectionContext'
import { ProjectionSteps } from './ProjectionSteps'
import { plannedInputs, projectPlan } from './planProjection'
import type { PlanView } from './usePlans'

export function GoalProjection({ goal }: { goal: OptimizationGoal }) {
  const plans = useContext(ProjectionContext)
  const view = plans?.views.find(({ plan }) => plan.agent === goal.agent)
  if (!view?.character) return null
  const swap = view.plan.wengine && view.wengine?.location !== goal.agent
  if (!swap && !view.materials.length) return null
  return <Projection goal={goal} view={view} />
}

export function usePlanProjection(goal: OptimizationGoal, view: PlanView) {
  const protectedAgents = useProtectedAgents()
  const { agent, shared } = useBuildInputs(
    view.character && {
      discIds: view.character.equippedDiscs,
      wengineId: view.character.equippedWengine,
    }
  )
  return useMemo(() => {
    const { inputs, issue, swap } = plannedInputs(
      goal,
      agent,
      shared,
      view,
      protectedAgents
    )
    if (!inputs) return { issue }
    const pending = loadCalculatorSheets(inputs)
    if (pending) throw pending
    return {
      result: projectPlan(goal, inputs),
      swapOnly: swap && projectPlan(goal, swap),
    }
  }, [goal, view, agent, shared, protectedAgents])
}

function ProjectionScore({
  result,
  swapOnly,
}: {
  result: NonNullable<ReturnType<typeof projectPlan>>
  swapOnly?: number
}) {
  const { t, i18n } = useTranslation('page_plan')
  const { target, value, gap, violations, meets } = result
  const percent = targetUnit(target) === '%'
  const format = getNumberFormat(i18n.language, {
    maximumFractionDigits: 2,
    style: percent ? 'percent' : 'decimal',
  }).format
  const display = (amount: number) =>
    target.several || (target.ref && isDamageRef(target.ref))
      ? t('projection.damage', { value: format(amount) })
      : format(amount)
  const smallest = percent ? 0.0001 : 0.01
  return (
    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 tabular-nums">
      {swapOnly !== undefined && (
        <span>{t('projection.swap', { value: display(swapOnly) })}</span>
      )}
      <strong className="text-heading">
        {t('projection.value', { value: display(value) })}
      </strong>
      {meets && <span>{t('projection.meets')}</span>}
      {gap > 0 && (
        <span>
          {t(gap < smallest ? 'projection.tiny' : 'projection.gap', {
            value: display(Math.max(gap, smallest)),
          })}
        </span>
      )}
      {violations.length > 0 && (
        <span>
          {t('projection.limits', {
            stats: getListFormat(i18n.language).format(
              violations.map(
                ({ tag }) => statKeyTextMap[getTagLabel(tag)] ?? tag.q
              )
            ),
          })}
        </span>
      )}
    </div>
  )
}

function Projection({
  goal,
  view,
}: {
  goal: OptimizationGoal
  view: PlanView
}) {
  const { t } = useTranslation([
    'page_plan',
    'charNames_gen',
    'wengineNames_gen',
  ])
  const { openStep } = useContext(ProjectionContext)!
  const { result, issue, swapOnly } = usePlanProjection(goal, view)
  const equipped = useWengine(view.character?.equippedWengine)
  const { plan, wengine: copy } = view
  const change = copy && copy.location !== goal.agent
  const owner = copy?.location && t(`charNames_gen:${copy.location}`)
  const engine = plan.wengine && t(`wengineNames_gen:${plan.wengine.key}`)
  return (
    <>
      {result && <ProjectionScore result={result} swapOnly={swapOnly?.value} />}
      {!result && !issue && <p>{t('projection.unavailable')}</p>}
      {engine && (
        <div className="text-sm">
          <button
            type="button"
            className="min-h-11 text-left text-primary underline underline-offset-4 md:min-h-7"
            onClick={() => openStep(plan.agent, 'wengine')}
          >
            {issue
              ? t('projection.engine', { engine })
              : change
                ? owner
                  ? t('projection.borrow', { engine, owner })
                  : t('projection.equip', { engine })
                : t('projection.keep', { engine })}
          </button>
          {copy && (
            <p className="text-muted-foreground">
              {t('projection.copy', {
                level: getLevelString(copy.level, copy.modification),
                phase: copy.phase,
                id: copy.id,
              })}
              {change &&
                !issue &&
                equipped &&
                ` · ${t('projection.replaces', { engine: t(`wengineNames_gen:${equipped.key}`) })}`}
            </p>
          )}
          {issue && <p>{t(`projection.${issue}`, { engine, owner })}</p>}
        </div>
      )}
      <ProjectionSteps view={view} blocked={!!issue} />
    </>
  )
}
