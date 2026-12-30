import type { Unit } from '@zenless-companion/common/util'
import {
  isDisc,
  type OptimizationGoal,
  planBuildEquip,
} from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { targetUnit } from '@zenless-companion/zzz/formula-ui'
import {
  Gain,
  UpgradeResults,
} from '@zenless-companion/zzz/formula-ui/upgrades'
import { Button } from '@zenless-companion/zzz/kit/button'
import type { DiscBuild } from '@zenless-companion/zzz/page-optimize/goal-search'
import {
  compareUpgrades,
  type GoalUpgrade,
  isBetter,
} from '@zenless-companion/zzz/solver'
import {
  BestFourth,
  goalOdds,
  upgradeOdds,
} from '@zenless-companion/zzz/ui/disc'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { DiscComparison, SwapColumns } from './DiscComparison'
import { analysisAction } from './goalAnalysis'
import { useDiscBuilds } from './useDiscBuilds'
import { formatOdds, useGoalMetric } from './useGoalMetric'

export function GoalDiscUpgrades({
  goal,
  projected,
  copy,
  focusCopy,
}: {
  goal: OptimizationGoal
  projected: boolean
  copy: string | null
  focusCopy: boolean
}) {
  const { t } = useTranslation(['page_plan', 'upgrades'])
  const { state, search, cancel } = useDiscBuilds(goal, true, projected)
  const linkedRow = useRef<HTMLLIElement>(null)
  useEffect(() => {
    if (focusCopy && copy && state?.status === 'done')
      linkedRow.current?.focus()
  }, [focusCopy, copy, state?.status])
  if (!state) return null
  if (state.status !== 'done') {
    const action = analysisAction[state.status]
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span role="status">
          {state.status === 'unavailable'
            ? t('goalDiscs.unavailable')
            : state.status === 'running' || state.status === 'pending'
              ? t('upgrades:checking')
              : t(`ownedGear.${state.status}`)}
        </span>
        <Button
          variant="outline"
          className="max-md:h-11"
          onClick={action === 'retry' ? search : cancel}
        >
          {t(`discBuilds.${action}`)}
        </Button>
      </div>
    )
  }
  const { fixed, companions, target } = state.result
  if (!fixed.length) return <p role="status">{t('goalDiscs.empty')}</p>
  const unit = targetUnit(target)
  const found = fixed
    .map((single) => ({
      single,
      example: companions.find(
        ({ upgrade }) => upgrade.meetsGoal && upgrade.disc.id === single.disc.id
      ),
    }))
    .filter(({ single, example }) => single.meetsGoal || example)
    .sort(
      (a, b) =>
        Number(b.single.disc.id === copy) - Number(a.single.disc.id === copy) ||
        Number(!!b.example) - Number(!!a.example) ||
        Number(b.single.meetsGoal) - Number(a.single.meetsGoal) ||
        compareUpgrades(
          a.example?.upgrade ?? a.single,
          b.example?.upgrade ?? b.single
        )
    )
  return (
    <div className="space-y-2 text-sm">
      <Button
        variant="ghost"
        className="float-right max-md:h-11"
        onClick={search}
      >
        {t('discBuilds.refresh')}
      </Button>
      <UpgradeResults
        label={t('goalDiscs.list')}
        items={found}
        status={
          <div className="flex min-h-11 flex-wrap items-center gap-x-3 md:min-h-9">
            <span>
              {t(projected ? 'nextAction.plannedBasis' : 'goalDiscs.basis')}
            </span>
            <span className="font-normal text-muted-foreground">
              {found.length
                ? t('goalDiscs.reachable', {
                    count: found.length,
                    total: fixed.length,
                  })
                : t('goalDiscs.unreachable')}
            </span>
          </div>
        }
        progress={undefined}
      >
        {({ single, example }) => (
          <li
            key={single.disc.id}
            ref={single.disc.id === copy ? linkedRow : undefined}
            tabIndex={-1}
            className="grid items-start gap-x-6 gap-y-3 py-3 outline-none focus-visible:ring-2 focus-visible:ring-ring @5xl:grid-cols-[minmax(0,1fr)_minmax(19rem,31%)]"
          >
            <div className="min-w-0">
              <DiscComparison
                kind="level"
                disc={single.disc}
                equipped={single.equipped}
              />
            </div>
            <div className="min-w-0">
              {single.meetsGoal && (
                <Outcomes
                  upgrade={single}
                  unit={unit}
                  goal={goal}
                  projected={projected}
                />
              )}
              {example && (
                <Companions
                  example={example}
                  goal={goal}
                  unit={unit}
                  projected={projected}
                />
              )}
            </div>
          </li>
        )}
      </UpgradeResults>
    </div>
  )
}

function Companions({
  example: { build, upgrade },
  projected,
  goal,
  unit,
}: {
  example: DiscBuild
  projected: boolean
  goal: OptimizationGoal
  unit: Unit
}) {
  const { database } = useDatabaseContext()
  const { t } = useTranslation([
    'page_plan',
    'charNames_gen',
    'wengineNames_gen',
  ])
  const plan = planBuildEquip(database, goal.agent, build)
  if (!plan) return null
  const changes = plan.slots.filter(
    ({ incoming }) => !isDisc(incoming) || incoming.id !== upgrade.disc.id
  )
  if (!changes.length) return null
  return (
    <section
      aria-label={t('discBuilds.other')}
      className="space-y-1 not-first:mt-3 not-first:border-t not-first:pt-2"
    >
      <p className="font-semibold">{t('discBuilds.other')}</p>
      <Outcomes
        upgrade={upgrade}
        unit={unit}
        goal={goal}
        projected={projected}
      />
      <details>
        <summary className="w-fit cursor-pointer py-3 text-primary md:py-1">
          {t('discBuilds.swaps', { count: changes.length })}
        </summary>
        {changes.some(
          ({ incoming, displaced }) => isDisc(incoming) && displaced
        ) && <SwapColumns />}
        {changes.map(({ incoming, displaced }) => {
          if (isDisc(incoming))
            return (
              <DiscComparison
                key={incoming.id}
                kind="swap"
                disc={incoming}
                equipped={
                  displaced && isDisc(displaced) ? displaced : undefined
                }
              />
            )
          const slot = t('discBuilds.engine', {
            name: t(`wengineNames_gen:${incoming.key}`),
          })
          return (
            <p key={incoming.id} className="text-muted-foreground">
              {[
                slot,
                incoming.id,
                incoming.location
                  ? t('discBuilds.wearer', {
                      agent: t(`charNames_gen:${incoming.location}`),
                    })
                  : t('discBuilds.free'),
                displaced && t('discBuilds.replace', { id: displaced.id }),
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )
        })}
      </details>
    </section>
  )
}

function Outcomes({
  upgrade,
  projected,
  unit,
  goal,
}: {
  upgrade: GoalUpgrade
  projected: boolean
  unit: Unit
  goal: OptimizationGoal
}) {
  const { t, i18n } = useTranslation('page_plan')
  const { eligibleBest, current } = upgrade
  const { amount: value } = useGoalMetric(goal.team)
  const odds = (n: number) => formatOdds(i18n.language, n)
  const goalRange = goalOdds(upgrade, odds)
  const improveRange = upgradeOdds(upgrade, odds)
  const showImprovement =
    improveRange &&
    (improveRange.text !== goalRange?.text ||
      improveRange.bestFourth?.join() !== goalRange?.bestFourth?.join())
  const best = upgrade.kind === 'exact' ? upgrade.value : upgrade.best
  const worst = upgrade.kind === 'exact' ? upgrade.value : upgrade.worst
  return (
    <div className="space-y-1 tabular-nums">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <strong className="text-positive">
          {goalRange
            ? t('goalDiscs.goal', { chance: goalRange.text })
            : t('goalDiscs.possible')}
        </strong>
      </div>
      {goalRange?.bestFourth && (
        <BestFourth goal stats={goalRange.bestFourth} />
      )}
      {showImprovement && (
        <div>
          <p>{t('goalDiscs.improve', { chance: improveRange.text })}</p>
          {improveRange.bestFourth && (
            <BestFourth stats={improveRange.bestFourth} />
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-x-3 text-muted-foreground">
        {upgrade.kind === 'rolled' && best !== worst && (
          <span>
            {t('goalDiscs.average', { value: value(upgrade.average) })}
          </span>
        )}
        {upgrade.kind === 'rolled' && (
          <span>
            {t(projected ? 'nextAction.plannedChange' : 'discBuilds.change')}{' '}
            <Gain value={upgrade.average} current={current} unit={unit} />
          </span>
        )}
      </div>
      <p className="text-muted-foreground">
        {best === worst
          ? t('goalDiscs.exact', { value: value(best) })
          : t('goalDiscs.range', { worst: value(worst), best: value(best) })}
      </p>
      {upgrade.kind === 'unknown' && !goalRange && (
        <p className="text-muted-foreground">{t('goalDiscs.unknown')}</p>
      )}
      {eligibleBest !== undefined && eligibleBest < best && (
        <p>{t('goalDiscs.eligible', { value: value(eligibleBest) })}</p>
      )}
      {eligibleBest !== undefined && !improveRange && (
        <p>
          {t(
            isBetter(eligibleBest, current)
              ? 'goalDiscs.better'
              : 'goalDiscs.noGain'
          )}
        </p>
      )}
    </div>
  )
}
