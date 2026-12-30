import {
  type BuildEquipPlan,
  type OptimizationGoal,
  planBuildEquip,
} from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { targetValue } from '@zenless-companion/zzz/formula-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  BlockingLimits,
  EquipBuild,
  EquipSession,
  GearArt,
  UndoEquip,
  useBuildPieces,
} from '@zenless-companion/zzz/page-optimize/goal-search'
import type { SolvedBuild } from '@zenless-companion/zzz/solver'
import { GearMoveProvider } from '@zenless-companion/zzz/ui/gear-move'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { ShareBuilds } from './GearComparison'
import { useGoalTarget } from './GoalProgress'
import { useGoalMetric } from './useGoalMetric'
import { useOwnedBuilds } from './useOwnedBuilds'

/** The equipped value, and the search for an owned build that beats it. */
export function useGoalGear(goal: OptimizationGoal) {
  const { target, calc } = useGoalTarget(goal.team)
  const value =
    !target.recommended &&
    target.hits.length === goal.team.frames.length &&
    target.hits.every((hit) => hit.available)
      ? targetValue(calc, target.agent, target)
      : undefined
  const equipped = Number.isFinite(value) ? value : undefined
  const needed = equipped !== undefined && equipped < goal.minimum
  const { state, ...job } = useOwnedBuilds(goal, needed)
  const running =
    state?.status === 'running' ||
    state?.status === 'queued' ||
    state?.status === 'paused'
  return { target, equipped, state, running, ...job }
}

/** What the button of an owned gear search does in each state. */
export const searchAction = (status: string, running: boolean) =>
  running
    ? 'cancel'
    : status === 'done'
      ? 'refresh'
      : status === 'pending' || status === 'stale'
        ? 'search'
        : 'retry'

export function OwnedGear({ goal }: { goal: OptimizationGoal }) {
  // Keep Undo and Live Import's checklist mounted as the equipped score changes.
  return (
    <GearMoveProvider agent={goal.agent}>
      <EquipSession agent={goal.agent}>
        <OwnedSearch goal={goal} />
        <UndoEquip />
      </EquipSession>
    </GearMoveProvider>
  )
}

function OwnedSearch({ goal }: { goal: OptimizationGoal }) {
  const { t } = useTranslation('page_plan')
  const { database } = useDatabaseContext()
  const { amount: format } = useGoalMetric(goal.team)
  const { state, running, search, cancel, isCurrent } = useGoalGear(goal)
  if (!state) return null
  const build = state.result?.builds[0]
  const gap = state.result?.gap
  const plan = build ? planBuildEquip(database, goal.agent, build) : undefined
  const worn = plan?.slots.length === 0
  return (
    <div className="space-y-2">
      {state.status === 'done' && state.result.builds.length > 0 && (
        <ShareBuilds goal={goal} builds={state.result.builds} />
      )}
      <div className="@container/builds flex flex-wrap items-center gap-x-3 gap-y-1">
        <div
          role="status"
          className="flex flex-wrap items-baseline gap-x-3 tabular-nums empty:hidden"
        >
          {worn && <span>{t('ownedGear.worn')}</span>}
          {!worn && build && gap !== undefined && (
            <>
              <strong className="text-heading">
                {t('ownedGear.best', { value: format(build.value) })}
              </strong>
              {gap === 0 ? (
                <span className="text-positive">{t('ownedGear.ready')}</span>
              ) : (
                <span>{t('ownedGear.remaining', { value: format(gap) })}</span>
              )}
            </>
          )}
          {state.status === 'done' &&
            !build &&
            (state.result.limits ? (
              <BlockingLimits limits={state.result.limits} />
            ) : (
              t('ownedGear.none')
            ))}
          {state.status !== 'done' && t(`ownedGear.${state.status}`)}
        </div>
        {plan && build && (
          <BuildReview
            plan={plan}
            goal={goal}
            build={build}
            isCurrent={isCurrent}
          />
        )}
        <Button
          variant={state.status === 'done' ? 'ghost' : 'outline'}
          title={state.status === 'done' ? t('ownedGear.refresh') : undefined}
          className="max-md:h-11"
          onClick={running ? cancel : search}
        >
          {t(`ownedGear.${searchAction(state.status, running)}`)}
        </Button>
      </div>
    </div>
  )
}

function BuildReview({
  goal,
  plan,
  build,
  isCurrent,
}: {
  goal: OptimizationGoal
  plan: BuildEquipPlan
  build: SolvedBuild
  isCurrent: () => boolean
}) {
  const { t } = useTranslation('page_plan')
  const pieces = useBuildPieces(build)
  const [params] = useSearchParams()
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (
      params.get('goal') === goal.agent &&
      params.get('gear') === 'owned' &&
      document.activeElement?.contains(button.current)
    )
      button.current?.focus()
  }, [params, goal.agent])
  return (
    <>
      {plan.slots.length > 0 && (
        <EquipBuild
          plan={plan}
          build={build}
          goalReview={{ team: goal.team, isCurrent, button }}
          name={t('ownedGear.name')}
        />
      )}
      <details className="open:order-last open:w-full">
        <summary className="w-fit cursor-pointer py-3 text-primary text-sm md:py-1">
          {t('ownedGear.pieces')}
        </summary>
        <GearArt {...pieces} detailed plan={plan} />
      </details>
    </>
  )
}
