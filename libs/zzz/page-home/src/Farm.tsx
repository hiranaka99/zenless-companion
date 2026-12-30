import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import type { AccountData, OptimizationGoal } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { registerEnglish } from '@zenless-companion/zzz/i18n'
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import {
  AccountActions,
  ActionContext,
  batteryPerDay,
  dailyNeeds,
  EtherBatteryInput,
  type FarmTask,
  farmToday,
  materialIcon,
  remainingClaims,
  sourceOf,
  unpricedMaterials,
  useEtherBatteries,
  useMaterialName,
  useNumberFormat,
  weeklyFights,
} from '@zenless-companion/zzz/page-plan/today'
import { cn } from 'cn'
import {
  type ReactNode,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import page_plan from '../../localization/assets/locales/en/page_plan.json'
import { Fact, strong } from './AccountFacts'
import { batteryToday, huntsDone } from './facts'
import { Hunts } from './Hunts'
import { textLink } from './styles'

registerEnglish({ page_plan })

/** Whether there is something to farm today, or only to upgrade, or neither. */
export type FarmStatus = 'farm' | 'upgrade' | 'idle'

/** With more tasks than this, all but the first ones wait behind a button. */
const shortList = 3

/** What to farm for the Agents in Plan, and the fights left this week. */
export function Farm({
  account,
  now,
  goals,
  hasPlans,
  onBatteryInput,
  onStatus,
  children,
}: {
  account: AccountData
  now: number
  goals: OptimizationGoal[]
  hasPlans: boolean
  /** Whether the input for Ether Batteries, with the number owned, is shown. */
  onBatteryInput: (shown: boolean) => void
  onStatus: (status: FarmStatus) => void
  children: ReactNode
}) {
  const { database } = useDatabaseContext()
  const done = useDataEntryBase(database.dbMeta, ({ hunts }) =>
    huntsDone(hunts, now)
  )
  const claims = remainingClaims(done)
  return (
    <AccountActions goals={goals} claims={claims}>
      {hasPlans && (
        <div className="min-w-0">
          <Today
            account={account}
            now={now}
            onBatteryInput={onBatteryInput}
            onStatus={onStatus}
          />
          <Unpriced />
          <Hunts done={done} now={now} />
        </div>
      )}
      {children}
    </AccountActions>
  )
}

function Unpriced() {
  const { t, i18n } = useTranslation('page_home')
  const name = useMaterialName()
  const {
    plans: { total },
  } = useContext(ActionContext)!
  const items = unpricedMaterials(total)
  if (!items.length) return null
  return (
    <p className="mb-2 text-sm text-muted-foreground">
      {t('daily.unpriced', {
        items: getListFormat(i18n.language).format(
          items.map(({ id }) => name(id))
        ),
      })}
    </p>
  )
}

/** What to spend the Battery on today. */
function Today({
  account,
  now,
  onBatteryInput,
  onStatus,
}: {
  account: AccountData
  now: number
  onBatteryInput: (shown: boolean) => void
  onStatus: (status: FarmStatus) => void
}) {
  const {
    plans: { total },
    claims,
  } = useContext(ActionContext)!
  const batteries = useEtherBatteries()
  const hasInput =
    batteries.owned > 0 &&
    total.some(({ id, missing }) => missing && sourceOf(id))
  useLayoutEffect(() => {
    onBatteryInput(hasInput)
    return () => onBatteryInput(false)
  }, [hasInput, onBatteryInput])
  return (
    <>
      <Tasks
        account={account}
        now={now}
        fights={claims ?? weeklyFights}
        extraCharge={batteries.charge}
        onStatus={onStatus}
      />
      {hasInput && <EtherBatteryInput {...batteries} />}
    </>
  )
}

function Tasks({
  account,
  now,
  fights,
  extraCharge,
  onStatus,
}: {
  account: AccountData
  now: number
  fights: number
  extraCharge: number
  onStatus: (status: FarmStatus) => void
}) {
  const { t, i18n } = useTranslation([
    'page_home',
    'page_plan',
    'charNames_gen',
  ])
  const materialName = useMaterialName()
  const number = useNumberFormat()
  const {
    plans: { views, stock },
    goals,
    actions,
  } = useContext(ActionContext)!
  const known = batteryToday(account, now)
  const battery = (known ?? batteryPerDay) + extraCharge
  const { plans, tasks, next } = useMemo(() => {
    const plans = dailyNeeds(views, goals, actions)
    const tasks = farmToday(plans, battery, fights)
    const next = tasks.length
      ? undefined
      : farmToday(plans, Number.POSITIVE_INFINITY, fights)[0]
    return { plans, tasks, next }
  }, [views, battery, fights, goals, actions])
  const names = (agents: FarmTask['agents']) =>
    getListFormat(i18n.resolvedLanguage).format(
      agents.map((agent) => t(`charNames_gen:${agent}`))
    )
  const openPlan = (agent?: FarmTask['agents'][number]) => ({
    to: agent ? `/plan?agent=${agent}` : '/plan',
    label: t('facts.openPlan'),
  })
  // Something can be missing that no known stage drops.
  const open = plans.filter(({ materials }) => materials.length)
  const isReady =
    !next &&
    open.length > 0 &&
    !open.some(({ materials }) => materials.some(({ missing }) => missing))
  const status = tasks.length ? 'farm' : isReady ? 'upgrade' : 'idle'
  useLayoutEffect(() => {
    onStatus(status)
    return () => onStatus('farm')
  }, [status, onStatus])
  const [showsAll, setShowsAll] = useState(false)

  if (!tasks.length) {
    if (next && next.stage !== 'hunt')
      return (
        <Fact
          line={
            <Trans
              t={t}
              i18nKey="facts.farmNothing"
              components={{ b: strong }}
            />
          }
          action={openPlan(next.agents[0])}
        >
          {t('facts.farmNext', {
            material: materialName(next.needed[0].id),
            name: names(next.agents),
            battery: number(next.batteryNeeded),
          })}
        </Fact>
      )
    if (!isReady) return null
    return (
      <Fact
        line={
          <Trans t={t} i18nKey="facts.farmReady" components={{ b: strong }} />
        }
        action={openPlan(open.length === 1 ? open[0].agent : undefined)}
      >
        {t('facts.farmUpgrade', {
          names: names(open.map(({ agent }) => agent)),
        })}
      </Fact>
    )
  }

  const shown =
    showsAll || tasks.length <= shortList
      ? tasks
      : tasks.slice(0, shortList - 1)
  const usesBattery = tasks.some(({ stage }) => stage !== 'hunt')
  const estimate = usesBattery && known === undefined
  const budget =
    known !== undefined
      ? t('facts.farmBattery', { battery: number(battery) })
      : extraCharge
        ? t('facts.farmDayWithBatteries', {
            battery: number(battery),
            perDay: batteryPerDay,
          })
        : t('facts.farmDay', { battery: batteryPerDay })
  return (
    <div>
      <Fact
        line={
          <Trans
            t={t}
            i18nKey={
              estimate
                ? 'daily.estimate'
                : tasks.some((task) =>
                      task.agents.some((agent) => agent !== tasks[0].agents[0])
                    )
                  ? 'facts.farmSeveral'
                  : 'facts.farm'
            }
            values={{ name: names(tasks[0].agents.slice(0, 1)) }}
            components={{ b: strong }}
          />
        }
        action={openPlan()}
      >
        {[usesBattery && budget, !stock && t('facts.farmNoStock')]
          .filter(Boolean)
          .join(' ')}
      </Fact>
      <ul aria-label={t('facts.farmList')} className="mt-2">
        {shown.map((task) => {
          const { stage, agents, needed } = task
          const [{ id }] = needed
          const partial =
            task.stage !== 'hunt' && task.batteryToday < task.batteryNeeded
          return (
            <li key={id} className="flex items-center gap-3 border-t py-1.5">
              <img
                src={materialIcon(id)}
                alt=""
                className="size-10 shrink-0 object-contain"
              />
              <div className="min-w-0 flex-1">
                <Line
                  start={materialName(id)}
                  end={
                    task.stage === 'hunt'
                      ? t('facts.farmFights', { count: task.fights })
                      : t(partial ? 'facts.farmTotal' : 'facts.farmCost', {
                          battery: number(task.batteryNeeded),
                        })
                  }
                  className="flex-wrap text-heading [&>span:first-child]:flex-1"
                />
                <Line
                  start={
                    <span className="flex flex-wrap gap-x-3">
                      {agents.map((agent, index) => {
                        const name = t(`charNames_gen:${agent}`)
                        const label = t('facts.farmFor', {
                          stage: t(`page_plan:farming.${stage}`),
                          names: name,
                        })
                        return (
                          <Link
                            key={agent}
                            className="inline-flex items-center min-h-11 md:min-h-7 text-primary underline"
                            to={`/plan?agent=${agent}`}
                            aria-label={label}
                          >
                            {index ? name : label}
                          </Link>
                        )
                      })}
                    </span>
                  }
                  end={
                    <>
                      {partial &&
                        `${t(estimate ? 'daily.estimatedSpend' : 'facts.farmToday', { battery: number(task.batteryToday) })} · `}
                      <NeededAmounts needed={needed} />
                    </>
                  }
                  className="flex-wrap text-muted-foreground text-sm"
                />
              </div>
            </li>
          )
        })}
      </ul>
      {tasks.length > shortList && (
        <button
          type="button"
          aria-expanded={showsAll}
          onClick={() => setShowsAll(!showsAll)}
          className={`cursor-pointer text-sm ${textLink} lg:py-1`}
        >
          {showsAll
            ? t('facts.farmLess')
            : t('facts.farmMore', { count: tasks.length - shown.length })}
        </button>
      )}
    </div>
  )
}

function Line({
  start,
  end,
  className,
}: {
  start: ReactNode
  end: ReactNode
  className: string
}) {
  return (
    <div className={cn('flex justify-between gap-x-4', className)}>
      <span>{start}</span>
      <span className="ml-auto max-w-full shrink-0 text-right tabular-nums">
        {end}
      </span>
    </div>
  )
}

/** All that is still missing, not only what today brings. */
function NeededAmounts({ needed }: { needed: FarmTask['needed'] }) {
  const { t } = useTranslation('page_home')
  const name = useMaterialName()
  const number = useNumberFormat()
  if (needed.length === 1)
    return t('facts.farmNeeded', { amount: number(needed[0].count) })
  return (
    <Trans
      t={t}
      i18nKey="facts.farmNeededRanks"
      components={{
        amounts: (
          <>
            {needed.map(({ id, count }) => (
              <span key={id} className="mr-1.5 whitespace-nowrap">
                <img
                  src={materialIcon(id)}
                  alt={name(id)}
                  title={name(id)}
                  className="mr-0.5 inline size-5 object-contain"
                />
                {number(count)}
              </span>
            ))}
          </>
        ),
      }}
    />
  )
}
