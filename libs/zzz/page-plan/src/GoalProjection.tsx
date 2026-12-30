import {
  getLevelString,
  statKeyTextMap,
  wengineMaxLevel,
} from '@zenless-companion/zzz/consts'
import type { OptimizationGoal } from '@zenless-companion/zzz/db'
import { useProtectedAgents, useWengine } from '@zenless-companion/zzz/db-ui'
import {
  getTagLabel,
  loadCalculatorSheets,
  useBuildInputs,
} from '@zenless-companion/zzz/formula-ui'
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import { StatLabel } from '@zenless-companion/zzz/svgicons/stat'
import { formatLabels } from '@zenless-companion/zzz/ui/components'
import { useContext, useEffect, useMemo, useRef } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { ProjectionContext } from './ProjectionContext'
import { ProjectionSteps } from './ProjectionSteps'
import { plannedInputs, projectPlan } from './planProjection'
import type { StepKey } from './planSteps'
import { useGoalMetric } from './useGoalMetric'
import type { PlanView } from './usePlans'

export function GoalProjection({ goal }: { goal: OptimizationGoal }) {
  const plans = useContext(ProjectionContext)
  const view = plans?.views.find(({ plan }) => plan.agent === goal.agent)
  if (!view?.character) return null
  const swap = view.plan.wengine && view.wengine?.location !== goal.agent
  if (!swap && !view.materials.length) return null
  return <Projection goal={goal} view={view} />
}

export function usePlanProjection(goal: OptimizationGoal, view?: PlanView) {
  const protectedAgents = useProtectedAgents()
  const { agent, shared } = useBuildInputs(
    view?.character && {
      discIds: view.character.equippedDiscs,
      wengineId: view.character.equippedWengine,
    }
  )
  return useMemo(() => {
    if (!view) return {}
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
      // Score just one step at today's progression, retaining the geared
      // member's current engine unless this step is the engine itself.
      scoreStep(key: StepKey) {
        const { character } = agent
        const { plan } = view
        const single = plannedInputs(
          goal,
          agent,
          shared,
          {
            ...view,
            plan: {
              ...character,
              agent: goal.agent,
              ...(key === 'wengineLevel'
                ? { wengine: plan.wengine }
                : key === 'level'
                  ? { level: plan.level, promotion: plan.promotion }
                  : { [key]: plan[key] }),
            },
          },
          protectedAgents
        )
        if (!single.inputs) return
        return projectPlan(goal, single.inputs)
      },
    }
  }, [goal, view, agent, shared, protectedAgents])
}

function ProjectionScore({
  team,
  result,
  swapOnly,
}: {
  team: OptimizationGoal['team']
  result: NonNullable<ReturnType<typeof projectPlan>>
  swapOnly?: number
}) {
  const { t, i18n } = useTranslation('page_plan')
  const { value, gap, violations, meets } = result
  const { amount: display, scale } = useGoalMetric(team)
  const smallest = 0.01 / scale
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
          <Trans
            t={t}
            i18nKey="projection.limits"
            components={{
              stats: (
                <>
                  {formatLabels(
                    getListFormat(i18n.language),
                    violations.map(({ tag }, i) => (
                      <StatLabel key={i} statKey={tag.attribute ?? tag.q}>
                        {statKeyTextMap[getTagLabel(tag)] ?? tag.q}
                      </StatLabel>
                    ))
                  )}
                </>
              ),
            }}
          />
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
  const [params] = useSearchParams()
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (params.get('goal') === goal.agent && params.get('step') === 'wengine')
      button.current?.focus()
  }, [params, goal.agent])
  const change = copy && copy.location !== goal.agent
  const owner = copy?.location && t(`charNames_gen:${copy.location}`)
  const engine = plan.wengine && t(`wengineNames_gen:${plan.wengine.key}`)
  return (
    <>
      {result && (
        <ProjectionScore
          team={goal.team}
          result={result}
          swapOnly={swapOnly?.value}
        />
      )}
      {!result && !issue && <p>{t('projection.unavailable')}</p>}
      {engine && (issue || change) && (
        <div className="text-sm">
          <button
            ref={button}
            type="button"
            className="min-h-11 text-left text-primary underline underline-offset-4 md:min-h-7"
            onClick={() => openStep(plan.agent, 'wengine')}
          >
            {issue
              ? t('projection.engine', { engine })
              : owner
                ? t('projection.borrow', { engine, owner })
                : t('projection.equip', { engine })}
          </button>
          {copy && (
            <p className="text-muted-foreground">
              {copy.level < wengineMaxLevel &&
                `${t('suggestions.level', { level: getLevelString(copy.level, copy.modification) })} · `}
              {t('projection.copy', { phase: copy.phase, id: copy.id })}
              {!issue &&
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
