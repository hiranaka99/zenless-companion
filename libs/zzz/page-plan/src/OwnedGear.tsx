import {
  getMainCharacterKey,
  getTeamTarget,
  isEnemyStunned,
  type OptimizationGoal,
  planBuildEquip,
} from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import {
  presetRows,
  resolveOptTarget,
  targetMetricKey,
  targetUnit,
  targetValue,
  useZzzCalcContext,
} from '@zenless-companion/zzz/formula-ui'
import { getNumberFormat } from '@zenless-companion/zzz/i18n/formatters'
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
import { useEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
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
  const { t, i18n } = useTranslation([
    'page_plan',
    'charNames_gen',
    'page_optimize',
  ])
  const { team, agent, minimum } = goal
  const calc = useZzzCalcContext()!
  const target = useMemo(() => {
    const owner = getMainCharacterKey(team)
    const { hits, settings } = getTeamTarget(team)
    if (!hits.length || hits.length !== team.frames.length) return
    return resolveOptTarget(
      owner,
      hits,
      isEnemyStunned(settings.conditionals, owner),
      presetRows(owner, calc)
    )
  }, [calc, team])
  const equipped = target?.hits.every((hit) => hit.available)
    ? targetValue(calc, target.agent, target)
    : undefined
  const needed =
    equipped !== undefined && Number.isFinite(equipped) && equipped < minimum
  const { state, search, cancel, isCurrent } = useOwnedBuilds(goal, needed)
  if (!target || !state) return null
  const build = state.result?.builds[0]
  const gap = state.result?.gap
  const ready = gap === 0
  const unit = targetUnit(target)
  const metric =
    target.ref?.sheet === 'stat'
      ? ''
      : t([
          `page_optimize:${targetMetricKey(target)}`,
          'page_optimize:unknownMetric',
        ])
  const format = (value: number) => {
    const number = getNumberFormat(i18n.language, {
      style: unit === '%' ? 'percent' : 'decimal',
      ...(value > 0 && value < 0.01
        ? { maximumSignificantDigits: 3 }
        : { maximumFractionDigits: 2 }),
    }).format(value)
    return [number, metric].filter(Boolean).join(' ')
  }
  const running =
    state.status === 'running' ||
    state.status === 'queued' ||
    state.status === 'paused'
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <div
          role="status"
          className="flex flex-wrap items-baseline gap-x-3 tabular-nums empty:hidden"
        >
          {build && gap !== undefined && (
            <>
              <strong className="text-heading">
                {t('ownedGear.best', { value: format(build.value) })}
              </strong>
              {ready ? (
                account ? (
                  <Link
                    className="py-3 font-semibold text-primary underline md:py-1"
                    to={`/plan?goal=${agent}&gear=owned`}
                  >
                    {t('ownedGear.open', {
                      agent: t(`charNames_gen:${agent}`),
                    })}
                  </Link>
                ) : (
                  <span className="text-positive">{t('ownedGear.ready')}</span>
                )
              ) : (
                <span>{t('ownedGear.remaining', { value: format(gap) })}</span>
              )}
            </>
          )}
          {state.status === 'done' &&
            !build &&
            (state.result?.limits ? (
              <BlockingLimits limits={state.result.limits} />
            ) : (
              t('ownedGear.none')
            ))}
          {state.status !== 'done' && t(`ownedGear.${state.status}`)}
        </div>
        <Button
          variant="outline"
          className="max-md:h-11"
          onClick={running ? cancel : search}
        >
          {t(
            running
              ? 'ownedGear.cancel'
              : state.status === 'done'
                ? 'ownedGear.refresh'
                : state.status === 'pending' || state.status === 'stale'
                  ? 'ownedGear.search'
                  : 'ownedGear.retry'
          )}
        </Button>
      </div>
      {!account && build && (
        <BuildReview goal={goal} build={build} isCurrent={isCurrent} />
      )}
    </div>
  )
}

function BuildReview({
  goal,
  build,
  isCurrent,
}: {
  goal: OptimizationGoal
  build: SolvedBuild
  isCurrent: () => boolean
}) {
  const { database } = useDatabaseContext()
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
  const plan = planBuildEquip(database, goal.agent, build)
  if (!plan) return null
  return (
    <div className="@container/builds space-y-2">
      <EquipBuild
        plan={plan}
        build={build}
        goalReview={{ team: goal.team, isCurrent, button }}
        name={t('ownedGear.name')}
      />
      <details>
        <summary className="w-fit cursor-pointer py-3 text-primary md:py-1">
          {t('ownedGear.pieces')}
        </summary>
        <GearArt {...pieces} detailed plan={plan} />
      </details>
    </div>
  )
}
