import {
  type BuildEquipPlan,
  type OptimizationGoal,
  planBuildEquip,
} from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { targetValue } from '@zenless-companion/zzz/formula-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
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
import { RefreshCwIcon } from 'lucide-react'
import { Suspense, useContext, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import { GearAdvice, gearKeys } from './GearAdvice'
import { GearChoices, ShareBuilds } from './GearComparison'
import { useGoalTarget } from './GoalProgress'
import { NextAction } from './NextAction'
import { useGoalMetric } from './useGoalMetric'
import { useOwnedBuilds } from './useOwnedBuilds'

type Props = { goal: OptimizationGoal; account: boolean }

export function OwnedGear(props: Props) {
  if (props.account) return <OwnedSearch {...props} />
  // Keep Undo and Live Import's checklist mounted as the equipped score changes.
  return (
    <GearMoveProvider agent={props.goal.agent}>
      <EquipSession agent={props.goal.agent}>
        <OwnedSearch {...props} />
        <UndoEquip />
      </EquipSession>
    </GearMoveProvider>
  )
}

function OwnedSearch({ goal, account }: Props) {
  const { t } = useTranslation(['page_plan', 'charNames_gen'])
  const { database } = useDatabaseContext()
  const { team, agent, minimum } = goal
  const { target, calc } = useGoalTarget(team)
  const { amount: format } = useGoalMetric(team)
  const equipped =
    !target.recommended &&
    target.hits.length === team.frames.length &&
    target.hits.every((hit) => hit.available)
      ? targetValue(calc, target.agent, target)
      : undefined
  const needed =
    equipped !== undefined && Number.isFinite(equipped) && equipped < minimum
  const { state, search, cancel, isCurrent } = useOwnedBuilds(goal, needed)
  const comparison = useContext(GearChoices)
  if (!state) return null
  const build = state.result?.builds[0]
  const gap = state.result?.gap
  const ready = gap === 0
  const plan = build ? planBuildEquip(database, agent, build) : undefined
  const list = comparison?.lists.find(({ agent: key }) => key === agent)
  const pick = comparison?.selection?.find((p) => p.goal === goal)
  // Never send the player to the individual best when the compatible
  // combination needs a different copy or a teammate's gear change.
  const shared =
    account &&
    !!list &&
    (!pick || pick.plan !== list.options[0]?.plan || pick.value !== pick.best)
  const sharedLabel = pick && pick.value >= minimum ? 'together' : 'shared'
  const name = t(`charNames_gen:${agent}`)
  const worn = !shared && plan?.slots.length === 0
  const running =
    state.status === 'running' ||
    state.status === 'queued' ||
    state.status === 'paused'
  return (
    <div className="space-y-2">
      {state.status === 'done' && state.result.builds.length > 0 && (
        <ShareBuilds goal={goal} builds={state.result.builds} />
      )}
      <div
        className={
          account
            ? 'flex items-center justify-between gap-2 text-muted-foreground'
            : '@container/builds flex flex-wrap items-center gap-x-3 gap-y-1'
        }
      >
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
              {shared ? (
                <GearAdvice
                  goal={goal}
                  keys={
                    pick && pick.value >= minimum
                      ? gearKeys(pick.plan.build)
                      : []
                  }
                  to={`/plan?goal=${agent}&gear=shared`}
                >
                  <Link
                    className="py-3 font-semibold text-primary underline md:py-1"
                    to={`/plan?goal=${agent}&gear=shared`}
                    aria-label={t(`nextAction.${sharedLabel}For`, {
                      agent: name,
                    })}
                  >
                    {t(`nextAction.${sharedLabel}`)}
                  </Link>
                </GearAdvice>
              ) : ready ? (
                account ? (
                  <GearAdvice
                    goal={goal}
                    keys={gearKeys(build)}
                    to={`/plan?goal=${agent}&gear=owned`}
                  >
                    <Link
                      className="py-3 font-semibold text-primary underline md:py-1"
                      to={`/plan?goal=${agent}&gear=owned`}
                      aria-label={t('ownedGear.open', { agent: name })}
                    >
                      {t('ownedGear.ready')}
                    </Link>
                  </GearAdvice>
                ) : (
                  <span className="text-positive">{t('ownedGear.ready')}</span>
                )
              ) : (
                !account && (
                  <span>
                    {t('ownedGear.remaining', { value: format(gap) })}
                  </span>
                )
              )}
            </>
          )}
          {state.status === 'done' &&
            !build &&
            (!account && state.result.limits ? (
              <BlockingLimits limits={state.result.limits} />
            ) : (
              t('ownedGear.none')
            ))}
          {state.status !== 'done' && t(`ownedGear.${state.status}`)}
        </div>
        {!account && plan && build && (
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
          className={
            account && state.status === 'done'
              ? 'size-11 shrink-0 md:size-8'
              : 'max-md:h-11'
          }
          onClick={running ? cancel : search}
        >
          {account && state.status === 'done' ? (
            <>
              <RefreshCwIcon aria-hidden className="size-4" />
              <span className="sr-only">{t('ownedGear.refresh')}</span>
            </>
          ) : (
            t(
              running
                ? 'ownedGear.cancel'
                : state.status === 'done'
                  ? 'ownedGear.refresh'
                  : state.status === 'pending' || state.status === 'stale'
                    ? 'ownedGear.search'
                    : 'ownedGear.retry'
            )
          )}
        </Button>
      </div>
      {shared && (
        <p>
          {pick
            ? t('gearComparison.score', { value: format(pick.value) })
            : t('nextAction.conflict')}
        </p>
      )}
      {account &&
        !ready &&
        !(pick && pick.value >= minimum) &&
        state.status === 'done' && (
          <Suspense fallback={<Skeleton className="h-8 w-64 max-w-full" />}>
            <div className="border-l-2 border-primary pl-3 [&_p]:text-muted-foreground">
              <NextAction goal={goal} equipped={equipped!} />
            </div>
          </Suspense>
        )}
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
