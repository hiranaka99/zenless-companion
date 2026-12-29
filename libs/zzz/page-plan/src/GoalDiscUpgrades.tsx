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
  TargetMetric,
  UpgradeResults,
  UpgradeRow,
} from '@zenless-companion/zzz/formula-ui/upgrades'
import { getNumberFormat } from '@zenless-companion/zzz/i18n/formatters'
import { Button } from '@zenless-companion/zzz/kit/button'
import type { DiscBuild } from '@zenless-companion/zzz/page-optimize/goal-search'
import {
  compareUpgrades,
  type GoalUpgrade,
  isBetter,
} from '@zenless-companion/zzz/solver'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useDiscBuilds } from './useDiscBuilds'
import { useGoalMetric } from './useGoalMetric'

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
  if (!state) return null
  if (state.status !== 'done') {
    const retry = ['failed', 'interrupted', 'partial', 'unavailable'].includes(
      state.status
    )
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
          onClick={retry ? search : cancel}
        >
          {t(retry ? 'discBuilds.retry' : 'discBuilds.cancel')}
        </Button>
      </div>
    )
  }
  const { fixed, tested, companions, target } = state.result
  if (!fixed.length) return <p role="status">{t('goalDiscs.empty')}</p>
  const unit = targetUnit(target)
  const found = fixed
    .map((single) => ({
      single,
      example: companions.find(
        (entry) => entry.upgrade.disc.id === single.disc.id
      ),
    }))
    .sort(
      (a, b) =>
        Number(b.single.disc.id === copy) - Number(a.single.disc.id === copy) ||
        Number(b.example?.upgrade.meetsGoal || b.single.meetsGoal) -
          Number(a.example?.upgrade.meetsGoal || a.single.meetsGoal) ||
        Number(!!b.example) - Number(!!a.example) ||
        Number(!!a.single.blocked) - Number(!!b.single.blocked) ||
        compareUpgrades(
          a.example?.upgrade ?? a.single,
          b.example?.upgrade ?? b.single
        )
    )
  return (
    <div className="space-y-2 text-sm">
      <p>{t(projected ? 'nextAction.plannedBasis' : 'goalDiscs.basis')}</p>
      <p>
        {t('discBuilds.scope', { tested: tested.length, total: fixed.length })}
      </p>
      <p>{t(companions.length ? 'discBuilds.model' : 'discBuilds.none')}</p>
      <p className="text-muted-foreground">
        {t('goalDiscs.scope')} {t('goalDiscs.odds')}
      </p>
      <Button variant="outline" className="max-md:h-11" onClick={search}>
        {t('discBuilds.refresh')}
      </Button>
      <UpgradeResults
        label={t('goalDiscs.list')}
        items={found}
        status={t('upgrades:checked', { count: found.length })}
        progress={undefined}
      >
        {({ single, example }) => (
          <UpgradeRow
            key={single.disc.id}
            upgrade={single}
            unit={unit}
            details={
              <Copies
                upgrade={single}
                focus={focusCopy && single.disc.id === copy}
              />
            }
            target={<TargetMetric target={target} />}
            numbers={
              <>
                <p className="font-semibold">{t('discBuilds.single')}</p>
                <Outcomes
                  upgrade={single}
                  unit={unit}
                  goal={goal}
                  projected={projected}
                />
                {example ? (
                  <Companions
                    example={example}
                    goal={goal}
                    unit={unit}
                    projected={projected}
                  />
                ) : (
                  tested.includes(single.disc.id) && (
                    <p>{t('discBuilds.failed')}</p>
                  )
                )}
              </>
            }
          />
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
    'discNames_gen',
    'wengineNames_gen',
  ])
  const plan = planBuildEquip(database, goal.agent, build)
  if (!plan) return null
  const changes = plan.slots.filter(
    ({ incoming }) => !isDisc(incoming) || incoming.id !== upgrade.disc.id
  )
  if (!changes.length) return <p>{t('discBuilds.same')}</p>
  return (
    <section
      aria-label={t('discBuilds.other')}
      className="mt-3 space-y-1 border-t pt-2"
    >
      <p className="font-semibold">{t('discBuilds.other')}</p>
      {changes.map(({ incoming, displaced }) => {
        const slot = isDisc(incoming)
          ? t('discBuilds.slot', {
              slot: incoming.slotKey,
              name: t(`discNames_gen:${incoming.setKey}`),
            })
          : t('discBuilds.engine', {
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
      <Outcomes
        upgrade={upgrade}
        unit={unit}
        goal={goal}
        projected={projected}
      />
    </section>
  )
}

function Copies({
  upgrade: { disc, equipped },
  focus,
}: {
  upgrade: GoalUpgrade
  focus: boolean
}) {
  const { t } = useTranslation(['page_plan', 'discNames_gen'])
  const ref = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (focus) ref.current?.focus()
  }, [focus])
  return (
    <>
      <p ref={ref} tabIndex={focus ? -1 : undefined}>
        {t(disc.location ? 'goalDiscs.copy' : 'goalDiscs.free', {
          id: disc.id,
        })}
      </p>
      {equipped && equipped.id !== disc.id && (
        <p>
          {t('goalDiscs.replaces', {
            id: equipped.id,
            set: t(`discNames_gen:${equipped.setKey}`),
            level: equipped.level,
          })}
        </p>
      )}
    </>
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
  const { blocked, meetsGoal, eligibleBest, current } = upgrade
  const { amount: value } = useGoalMetric(goal.team)
  const percent = getNumberFormat(i18n.language, {
    style: 'percent',
    maximumSignificantDigits: 3,
  }).format
  const odds = (n: number) =>
    n > 0.999 && n < 1 ? `>${percent(0.999)}` : percent(n)
  const best = upgrade.kind === 'exact' ? upgrade.value : upgrade.best
  const worst = upgrade.kind === 'exact' ? upgrade.value : upgrade.worst
  return (
    <div className="space-y-1 tabular-nums">
      <strong className={meetsGoal ? 'text-positive' : 'text-heading'}>
        {blocked
          ? t(`goalDiscs.${blocked}`)
          : t(meetsGoal ? 'goalDiscs.possible' : 'goalDiscs.short')}
      </strong>
      <p>
        {best === worst
          ? t('goalDiscs.exact', { value: value(best) })
          : t('goalDiscs.range', { worst: value(worst), best: value(best) })}
      </p>
      {upgrade.kind === 'rolled' && (
        <>
          {best !== worst && (
            <p>{t('goalDiscs.average', { value: value(upgrade.average) })}</p>
          )}
          {!blocked && (
            <p>
              {t(projected ? 'nextAction.plannedChange' : 'discBuilds.change')}{' '}
              <Gain value={upgrade.average} current={current} unit={unit} />
            </p>
          )}
          {!blocked && (
            <div className="flex flex-wrap gap-x-3 font-medium">
              <span>
                {t('goalDiscs.goal', { chance: odds(upgrade.goalChance) })}
              </span>
              <span>
                {t('goalDiscs.improve', { chance: odds(upgrade.chance) })}
              </span>
            </div>
          )}
        </>
      )}
      {eligibleBest !== undefined && eligibleBest < best && (
        <p>{t('goalDiscs.eligible', { value: value(eligibleBest) })}</p>
      )}
      {eligibleBest !== undefined && upgrade.kind !== 'rolled' && (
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
