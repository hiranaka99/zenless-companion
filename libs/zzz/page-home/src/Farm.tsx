import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import type { AccountData } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { registerEnglish } from '@zenless-companion/zzz/i18n'
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import {
  batteryPerDay,
  EtherBatteryInput,
  type FarmTask,
  farmToday,
  materialIcon,
  sourceOf,
  useEtherBatteries,
  useMaterialName,
  useNumberFormat,
  usePlans,
  weeklyFights,
} from '@zenless-companion/zzz/page-plan/today'
import { cn } from 'cn'
import { type ReactNode, useMemo } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import page_plan from '../../localization/assets/locales/en/page_plan.json'
import { Fact, strong } from './Facts'
import { batteryToday, huntsDone } from './facts'
import { Hunts } from './Hunts'
import { textLink } from './styles'

registerEnglish({ page_plan })

const maxTasks = 4

/** What to farm for the Agents in Plan, and the fights left this week. */
export function Farm(props: { account: AccountData; now: number }) {
  const { database } = useDatabaseContext()
  const done = useDataEntryBase(database.dbMeta, ({ hunts }) =>
    huntsDone(hunts, props.now)
  )
  const { views, stock, total } = usePlans()
  const batteries = useEtherBatteries()
  return (
    <div className="min-w-0">
      <Today
        {...props}
        views={views}
        hasStock={!!stock}
        extraCharge={batteries.charge}
        fights={Math.max(weeklyFights - (done ?? 0), 0)}
      />
      {total.some(({ id, missing }) => missing && sourceOf(id)) && (
        <EtherBatteryInput {...batteries} />
      )}
      <Hunts done={done} now={props.now} />
    </div>
  )
}

/** What to spend the Battery on today. */
function Today({
  account,
  now,
  views,
  hasStock,
  extraCharge,
  fights,
}: {
  views: ReturnType<typeof usePlans>['views']
  hasStock: boolean
  extraCharge: number
  account: AccountData
  now: number
  fights: number
}) {
  const { t, i18n } = useTranslation([
    'page_home',
    'page_plan',
    'charNames_gen',
  ])
  const materialName = useMaterialName()
  const number = useNumberFormat()
  const known = batteryToday(account, now)
  const battery = (known ?? batteryPerDay) + extraCharge
  const { plans, tasks, next } = useMemo(() => {
    const plans = views.map(({ plan, materials }) => ({
      agent: plan.agent,
      materials,
    }))
    const tasks = farmToday(plans, battery, fights)
    const next = tasks.length
      ? undefined
      : farmToday(plans, Number.POSITIVE_INFINITY, fights)[0]
    return { plans, tasks, next }
  }, [views, battery, fights])
  const names = (agents: FarmTask['agents']) =>
    getListFormat(i18n.resolvedLanguage).format(
      agents.map((agent) => t(`charNames_gen:${agent}`))
    )
  const planLink = (count = 0) => (
    <Link to="/plan" className={`whitespace-nowrap ${textLink}`}>
      {count ? t('facts.openPlanMore', { count }) : t('facts.openPlan')}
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
          {planLink()}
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
        {planLink()}
      </Fact>
    )
  }

  const shown = tasks.slice(0, maxTasks)
  const usesBattery = tasks.some(({ stage }) => stage !== 'hunt')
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
              tasks.some((task) =>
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
        {!hasStock && `${t('facts.farmNoStock')} `}
        {planLink(tasks.length - shown.length)}
      </Fact>
      <ul aria-label={t('facts.farmList')} className="mt-3 max-w-md border-b">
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
                  start={t('facts.farmFor', {
                    stage: t(`page_plan:farming.${stage}`),
                    names: names(agents),
                  })}
                  end={
                    <>
                      {partial &&
                        `${t('facts.farmToday', { battery: number(task.batteryToday) })} · `}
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
