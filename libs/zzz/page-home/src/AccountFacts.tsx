import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { AccountData } from '@zenless-companion/zzz/db'
import { useDatabaseContext, useNow } from '@zenless-companion/zzz/db-ui'
import {
  getDateTimeFormat,
  getListFormat,
  getNumberFormat,
} from '@zenless-companion/zzz/i18n/formatters'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import {
  etherBatteries,
  etherCharge,
} from '@zenless-companion/zzz/page-plan/batteries'
import { optimizeAddress } from '@zenless-companion/zzz/util'
import { lazy, type ReactNode, Suspense, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import {
  type BatteryFact,
  batteryCap,
  batteryFact,
  type Duration,
  durationBetween,
  type GearFact,
  type PullFact,
  pullFact,
} from './facts'
import { GearPicker, type GearSelection } from './GearPicker'
import { textLink } from './styles'

// The cost of every upgrade is too large for the first load.
const Farm = lazy(() =>
  import('./Farm.js').then(({ Farm }) => ({ default: Farm }))
)
const OptimizationGoals = lazy(() =>
  import('@zenless-companion/zzz/page-plan/goals').then(
    ({ OptimizationGoals }) => ({ default: OptimizationGoals })
  )
)

export function Facts({
  gear,
  account,
}: {
  gear?: GearSelection & { fact: GearFact | undefined }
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
    <p className="text-[1.0625rem]">
      {t('facts.etherBatteries', {
        count: owned,
        charge: getNumberFormat(i18n.language).format(etherCharge(owned)),
      })}
    </p>
  )
  const { updatedAt } = account
  // Older data can differ from what the game shows by now.
  const isOld = updatedAt !== undefined && now - updatedAt >= 3600
  return (
    <section
      aria-label={t('facts.title')}
      className={
        hasPlans || goals.length
          ? 'grid gap-6 lg:[&_h2]:text-[clamp(2.75rem,4vw,3.5rem)]'
          : 'grid gap-8 lg:gap-10'
      }
    >
      {(hasPlans || goals.length > 0) && (
        <Suspense fallback={<Skeleton className="h-56 max-w-md" />}>
          <Farm
            account={account}
            now={now}
            goals={goals}
            hasPlans={hasPlans}
            onBatteryInput={setHasBatteryInput}
          >
            {goals.length > 0 && (
              <Suspense fallback={<Skeleton className="h-32 max-w-md" />}>
                <OptimizationGoals goals={goals} account />
              </Suspense>
            )}
          </Farm>
        </Suspense>
      )}
      {gear && <Gear {...gear} />}
      {pulls && <Pulls fact={pulls} now={now} />}
      {battery ? (
        <div>
          <Battery fact={battery} now={now} />
          {reserve}
        </div>
      ) : (
        reserve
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
  'font-display text-[clamp(2.75rem,5.4vw,4.875rem)] text-muted-foreground leading-[.98]'
export const strong = <span className="text-heading" />

export function Fact({
  line,
  children,
}: {
  line: ReactNode
  children?: ReactNode
}) {
  return (
    <div>
      <h2 className={factHeading}>{line}</h2>
      {children && <p className="mt-2 text-[1.0625rem]">{children}</p>}
    </div>
  )
}

function Gear({
  fact,
  ...selection
}: GearSelection & { fact: GearFact | undefined }) {
  const { t } = useTranslation('page_home')
  const filtered = selection.tracked < selection.agents.length
  const heading =
    fact?.kind === 'geared' && filtered ? 'trackedGeared' : fact?.kind
  return (
    <Fact
      line={
        fact ? (
          <Trans
            t={t}
            i18nKey={`facts.${heading}`}
            count={fact.kind === 'needGear' ? fact.agents.length : fact.count}
            components={{ b: strong }}
          />
        ) : (
          t('facts.remindersOff')
        )
      }
    >
      {fact && <GearDetail fact={fact} />}
      <GearPicker {...selection} />
    </Fact>
  )
}

function GearDetail({ fact }: { fact: GearFact }) {
  const { t, i18n } = useTranslation(['page_home', 'charNames_gen'])
  if (fact.kind === 'geared') return t('facts.gearedDetail')

  const { kind, agents } = fact
  const name = (key: CharacterKey) => t(`charNames_gen:${key}`)
  const shown = agents.length > 4 ? agents.slice(0, 3) : agents
  const list = shown.map(name)
  const others = agents.length - shown.length
  if (others) list.push(t('facts.others', { count: others }))
  const names = getListFormat(i18n.resolvedLanguage).format(list)
  const [first] = agents
  const needsGear = kind === 'needGear'
  return (
    <>
      {/* The link already names a single Agent that needs gear. */}
      {!(needsGear && agents.length === 1) &&
        `${t(needsGear ? 'facts.names' : 'facts.equippedBy', { names })} `}
      <Link
        to={needsGear ? optimizeAddress(first) : `/characters/${first}`}
        className={textLink}
      >
        {t(needsGear ? 'facts.findBuild' : 'facts.openAgent', {
          name: name(first),
        })}
      </Link>
    </>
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
    >
      {affordable !== undefined &&
        `${t('facts.afford', { count: affordable })} `}
      {endsAt !== undefined &&
        `${t(endsAt > now ? 'facts.channelEnds' : 'facts.channelEnded', {
          time: formatDuration(durationBetween(endsAt, now)),
        })} `}
      <Link to="/pulls" className={textLink}>
        {t('facts.openPulls')}
      </Link>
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
