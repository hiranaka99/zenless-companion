import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { AccountData } from '@zenless-companion/zzz/db'
import { useDatabaseContext, useNow } from '@zenless-companion/zzz/db-ui'
import {
  getDateTimeFormat,
  getListFormat,
  getNumberFormat,
} from '@zenless-companion/zzz/i18n/formatters'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import {
  etherBatteries,
  etherCharge,
} from '@zenless-companion/zzz/page-plan/batteries'
import { optimizeAddress } from '@zenless-companion/zzz/util'
import { cn } from 'cn'
import {
  createContext,
  lazy,
  type ReactNode,
  Suspense,
  useContext,
  useState,
} from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import type { FarmStatus } from './Farm'
import {
  type BatteryFact,
  batteryCap,
  batteryFact,
  type Duration,
  durationBetween,
  type FactKey,
  factKeys,
  type GearFact,
  leadFact,
  type PullFact,
  pullFact,
} from './facts'
import { textLink } from './styles'

// The cost of every upgrade is too large for the first load.
const Farm = lazy(() =>
  import('./Farm.js').then(({ Farm }) => ({ default: Farm }))
)
const HomeGoals = lazy(() =>
  import('@zenless-companion/zzz/page-plan/goals').then(({ HomeGoals }) => ({
    default: HomeGoals,
  }))
)

export function Facts({
  gear: gearNow,
  account,
}: {
  /** Only shown when there is nothing to farm. */
  gear?: GearFact
  account: AccountData
}) {
  const { t, i18n } = useTranslation('page_home')
  const formatDuration = useDuration()
  const now = useNow()
  const { database } = useDatabaseContext()
  const { goals } = useDataEntryBase(database.optimizationGoals)
  const hasPlans = useDataEntryBase(
    database.plans,
    ({ plans }) => plans.length > 0
  )
  const pulls = pullFact(account, now)
  const battery = batteryFact(account, now)
  const owned = etherBatteries(account) ?? 0
  const [hasBatteryInput, setHasBatteryInput] = useState(false)
  const reserve = owned > 0 && !hasBatteryInput && (
    <p>
      {t('facts.etherBatteries', {
        count: owned,
        charge: getNumberFormat(i18n.language).format(etherCharge(owned)),
      })}
    </p>
  )
  // Until the plans are loaded, most likely one of them needs something.
  const [farmStatus, setFarmStatus] = useState<FarmStatus>('farm')
  const canFarm = hasPlans && farmStatus !== 'idle'
  const gear = hasPlans && farmStatus === 'farm' ? undefined : gearNow
  const { updatedAt } = account
  const urgent = leadFact({ canFarm, gear, pulls, battery }, updatedAt, now)
  // Older data can differ from what the game shows by now.
  const isOld = updatedAt !== undefined && now - updatedAt >= 3600
  // Nothing moves while the player uses the facts.
  const [held, setHeld] = useState<FactKey>()
  const facts: Record<FactKey, ReactNode> = {
    farm: (hasPlans || goals.length > 0) && (
      <Suspense fallback={<Skeleton className="h-56" />}>
        <Farm
          account={account}
          now={now}
          goals={goals}
          hasPlans={hasPlans}
          onBatteryInput={setHasBatteryInput}
          onStatus={setFarmStatus}
        >
          {goals.length > 0 && (
            <div className={cn('min-w-0', hasPlans && 'mt-3')}>
              <Suspense fallback={<Skeleton className="h-20" />}>
                <HomeGoals goals={goals} />
              </Suspense>
            </div>
          )}
        </Farm>
      </Suspense>
    ),
    gear: gear && <Gear fact={gear} />,
    pulls: pulls && <Pulls fact={pulls} now={now} />,
    battery: (battery || reserve) && (
      <>
        {battery && <Battery fact={battery} now={now} />}
        {reserve}
      </>
    ),
  }
  const lead = held && facts[held] ? held : urgent
  // Stable keys keep each fact mounted when another one takes the lead.
  const order = lead
    ? [lead, ...factKeys.filter((key) => key !== lead)]
    : factKeys
  return (
    <section
      aria-label={t('facts.title')}
      onFocus={() => setHeld(lead)}
      onBlur={() => setHeld(undefined)}
      className="grid max-w-xl gap-3 [&>div+div]:border-t [&>div+div]:pt-2.5"
    >
      {order.map(
        (key) =>
          facts[key] && (
            <div key={key} className="min-w-0">
              <Lead value={key === lead}>{facts[key]}</Lead>
            </div>
          )
      )}
      {isOld && (pulls || battery || owned > 0) && (
        <p className="text-muted-foreground text-sm">
          {t('facts.age', {
            time: formatDuration(durationBetween(updatedAt, now)),
          })}
        </p>
      )}
    </section>
  )
}

export const factHeading =
  'font-display text-[clamp(2.75rem,min(5.4vw,8svh),4.875rem)] text-balance text-muted-foreground leading-[.98]'
export const strong = <span className="text-heading" />

/** Whether a fact is the one that can wait the least. */
const Lead = createContext(false)

/** The lead is set large and its action is the filled button of the page. */
export function Fact({
  line,
  children,
  action,
}: {
  line: ReactNode
  children?: ReactNode
  action?: { to: string; label: string }
}) {
  const isLead = useContext(Lead)
  return (
    <div>
      <h2
        className={
          isLead
            ? factHeading
            : 'font-display text-[1.75rem] text-muted-foreground leading-tight'
        }
      >
        {line}
      </h2>
      {(children || action) && (
        <div
          className={cn(
            'flex flex-wrap',
            isLead
              ? 'mt-2 items-center gap-x-5 gap-y-2'
              : 'items-baseline gap-x-4'
          )}
        >
          {(children || (action && !isLead)) && (
            <p className={cn(isLead && 'text-[1.0625rem]')}>
              {children}{' '}
              {action && !isLead && (
                <Link to={action.to} className={textLink}>
                  {action.label}
                </Link>
              )}
            </p>
          )}
          {action && isLead && (
            <Button asChild className="h-11 lg:h-10">
              <Link to={action.to}>{action.label}</Link>
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

function Gear({ fact }: { fact: GearFact }) {
  const { t, i18n } = useTranslation(['page_home', 'charNames_gen'])
  const line = (count: number) => (
    <Trans
      t={t}
      i18nKey={`facts.${fact.kind}`}
      count={count}
      components={{ b: strong }}
    />
  )
  if (fact.kind === 'geared')
    return <Fact line={line(fact.count)}>{t('facts.gearedDetail')}</Fact>

  const { agents } = fact
  const name = (key: CharacterKey) => t(`charNames_gen:${key}`)
  const shown = agents.length > 4 ? agents.slice(0, 3) : agents
  const list = shown.map(name)
  const others = agents.length - shown.length
  if (others) list.push(t('facts.others', { count: others }))
  const names = getListFormat(i18n.resolvedLanguage).format(list)
  const [first] = agents
  if (fact.kind === 'lowDiscs')
    return (
      <Fact
        line={line(fact.count)}
        action={{
          to: `/characters/${first}`,
          label: t('facts.openAgent', { name: name(first) }),
        }}
      >
        {t('facts.equippedBy', { names })}
      </Fact>
    )
  return (
    <Fact
      line={line(agents.length)}
      action={{
        to: fact.needsWengine ? `/characters/${first}` : optimizeAddress(first),
        label: t(
          fact.needsWengine ? 'facts.chooseWengine' : 'facts.findBuild',
          {
            name: name(first),
          }
        ),
      }}
    >
      {/* The action already names a single Agent. */}
      {agents.length > 1 && t('facts.names', { names })}
    </Fact>
  )
}

function Pulls({ fact, now }: { fact: PullFact; now: number }) {
  const { t } = useTranslation('page_home')
  const formatDuration = useDuration()
  const { pulls, affordable, endsAt } = fact
  return (
    <Fact
      line={
        <Trans
          t={t}
          i18nKey="facts.pulls"
          count={pulls}
          components={{ b: strong }}
        />
      }
      action={{ to: '/pulls', label: t('facts.openPulls') }}
    >
      {[
        affordable !== undefined && t('facts.afford', { count: affordable }),
        endsAt !== undefined &&
          t(endsAt > now ? 'facts.channelEnds' : 'facts.channelEnded', {
            time: formatDuration(durationBetween(endsAt, now)),
          }),
      ]
        .filter(Boolean)
        .join(' ')}
    </Fact>
  )
}

function Battery({ fact, now }: { fact: BatteryFact; now: number }) {
  const { t, i18n } = useTranslation('page_home')
  if (fact.kind === 'filling')
    return (
      <Fact
        line={
          <Trans
            t={t}
            i18nKey="facts.batteryFullAt"
            values={{ time: formatTime(fact.fullAt, now, i18n.language) }}
            components={{ b: strong }}
          />
        }
      >
        {t('facts.batteryNow', { charge: fact.charge, cap: batteryCap })}
      </Fact>
    )
  return (
    <Fact
      line={
        <Trans t={t} i18nKey="facts.batteryFull" components={{ b: strong }} />
      }
    >
      {fact.kind === 'full' &&
        t('facts.batterySince', {
          time: formatTime(fact.fullAt, now, i18n.language),
        })}
    </Fact>
  )
}

/** The Battery fills within a day, so only a time in the past needs its date. */
function formatTime(time: number, now: number, language: string) {
  const date = new Date(time * 1000)
  const isPastDay =
    time < now && date.toDateString() !== new Date(now * 1000).toDateString()
  return getDateTimeFormat(language, {
    ...(isPastDay && { month: 'short', day: 'numeric' }),
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

function useDuration() {
  const { t } = useTranslation('page_home')
  return ({ unit, count }: Duration) => t(`duration.${unit}`, { count })
}
