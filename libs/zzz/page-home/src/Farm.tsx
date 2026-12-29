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
import { type ReactNode, useContext, useMemo } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import page_plan from '../../localization/assets/locales/en/page_plan.json'
import { Fact, strong } from './AccountFacts'
import { batteryToday, huntsDone } from './facts'
import { Hunts } from './Hunts'
import { textLink } from './styles'

registerEnglish({ page_plan })

/** What to farm for the Agents in Plan, and the fights left this week. */
export function Farm({
  account,
  now,
  goals,
  hasPlans,
  children,
}: {
  account: AccountData
  now: number
  goals: OptimizationGoal[]
  hasPlans: boolean
  children: ReactNode
}) {
  const { database } = useDatabaseContext()
  const done = useDataEntryBase(database.dbMeta, ({ hunts }) =>
    huntsDone(hunts, now)
  )
  const claims = remainingClaims(done)
  return (
    <AccountActions goals={goals} claims={claims}>
      {children}
      {hasPlans && (
        <div className="min-w-0">
          <Today account={account} now={now} />
          <Unpriced />
          <Hunts done={done} now={now} />
        </div>
      )}
    </AccountActions>
  )
}

function Unpriced() {
  const { t, i18n } = useTranslation(['page_home', 'charNames_gen'])
  const name = useMaterialName()
  const {
    plans: { views },
  } = useContext(ActionContext)!
  return views.map(({ plan, materials }) => {
    const items = unpricedMaterials(materials)
    if (!items.length) return null
    return (
      <p className="mt-2 text-sm text-muted-foreground" key={plan.agent}>
        <Link className={textLink} to={`/plan?agent=${plan.agent}`}>
          {t(`charNames_gen:${plan.agent}`)}
        </Link>
        {' · '}
        {t('daily.unpriced', {
          items: getListFormat(i18n.language).format(
            items.map(({ id }) => name(id))
          ),
        })}
      </p>
    )
  })
}

/** What to spend the Battery on today. */
function Today({ account, now }: { account: AccountData; now: number }) {
  const {
    plans: { total },
    claims,
  } = useContext(ActionContext)!
  const batteries = useEtherBatteries()
  return (
    <>
      <Tasks
        account={account}
        now={now}
        fights={claims ?? weeklyFights}
        extraCharge={batteries.charge}
      />
      {total.some(({ id, missing }) => missing && sourceOf(id)) && (
        <EtherBatteryInput {...batteries} />
      )}
    </>
  )
}

function Tasks({
  account,
  now,
  fights,
  extraCharge,
}: {
  account: AccountData
  now: number
  fights: number
  extraCharge: number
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
  const planLink = (agent?: FarmTask['agents'][number]) => (
    <Link
      to={agent ? `/plan?agent=${agent}` : '/plan'}
      className={`whitespace-nowrap ${textLink}`}
    >
      {t('facts.openPlan')}
    </Link>
  )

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
        >
          {t('facts.farmNext', {
            material: materialName(next.needed[0].id),
            name: names(next.agents),
            battery: number(next.batteryNeeded),
          })}{' '}
          {planLink(next.agents[0])}
        </Fact>
      )
    // Something can be missing that no known stage drops.
    const open = plans.filter(({ materials }) => materials.length)
    if (
      !open.length ||
      open.some(({ materials }) => materials.some(({ missing }) => missing))
    )
      return null
    return (
      <Fact
        line={
          <Trans t={t} i18nKey="facts.farmReady" components={{ b: strong }} />
        }
      >
        {t('facts.farmUpgrade', {
          names: names(open.map(({ agent }) => agent)),
        })}{' '}
        {planLink(open.length === 1 ? open[0].agent : undefined)}
      </Fact>
    )
  }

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
  const spend = tasks.reduce(
    (sum, task) => sum + (task.stage === 'hunt' ? 0 : task.batteryToday),
    0
  )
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
      >
        {usesBattery && `${budget} `}
        {usesBattery &&
          known !== undefined &&
          `${t('daily.budget', { spend, battery })} `}
        {!stock && `${t('facts.farmNoStock')} `}
        {planLink()}
      </Fact>
      <ul aria-label={t('facts.farmList')} className="mt-3 max-w-md border-b">
        {tasks.map((task) => {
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
