import { useDataManagerValues } from '@zenless-companion/common/database-ui'
import { type EndgameMode, endgameModes } from '@zenless-companion/zzz/db'
import {
  type Period,
  useCurrentPeriods,
  useDatabaseContext,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@zenless-companion/zzz/kit/collapsible'
import { SectionHeading } from '@zenless-companion/zzz/kit/page'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { ChevronDownIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  daysUntil,
  type RoomPlace,
  roomOf,
  roomsOf,
  ruleOf,
  sortStages,
} from './endgame'
import { FightRow } from './FightRow'

/** The current Deadly Assault and Shiyu Defense, with a squad for each fight. */
export function Endgame() {
  const { t } = useTranslation('page_squads')
  const [attempt, setAttempt] = useState(0)
  const retry = () => setAttempt((attempt) => attempt + 1)
  const periods = useCurrentPeriods(true, attempt)
  usePeriodEnd(Object.values(periods), retry)
  return (
    <div className="divide-y">
      {endgameModes.map((mode) => {
        const period = periods[mode]
        const name = t(`endgame.modes.${mode}`)
        return (
          <section key={mode} aria-label={name} className="py-8">
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <SectionHeading className="text-4xl">{name}</SectionHeading>
              {period && <PeriodEnd end={period.end} />}
            </div>
            {period ? (
              <PeriodStages mode={mode} period={period} />
            ) : period === null ? (
              <div role="alert" className="mt-3 max-w-2xl">
                <p className="mb-4">{t('endgame.missing', { mode: name })}</p>
                <Button
                  variant="outline"
                  className="h-11 md:h-9"
                  onClick={retry}
                >
                  {t('endgame.retry')}
                </Button>
              </div>
            ) : (
              <div
                role="progressbar"
                aria-label={t('endgame.loading', { mode: name })}
                className="mt-6 space-y-6"
              >
                {[0, 1, 2].map((row) => (
                  <Skeleton key={row} className="h-24 w-full" />
                ))}
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}

/** A page that stays open goes on to the next period. */
function usePeriodEnd(
  periods: (Period | null | undefined)[],
  onEnd: () => void
) {
  const end = Math.min(
    ...periods.flatMap((period) => (period ? +period.end : []))
  )
  // biome-ignore lint/correctness/useExhaustiveDependencies: only another end needs another timer
  useEffect(() => {
    const delay = end - Date.now() + 1000
    // Browsers run a longer timer at once.
    if (!(delay < 2 ** 31)) return undefined
    const timer = setTimeout(onEnd, Math.max(delay, 0))
    return () => clearTimeout(timer)
  }, [end])
}

function PeriodEnd({ end }: { end: Date }) {
  const { t, i18n } = useTranslation('page_squads')
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'long' })
  const relative = new Intl.RelativeTimeFormat(i18n.language, {
    numeric: 'auto',
  })
  return (
    <p className="text-muted-foreground">
      {t('endgame.ends', {
        date: date.format(end),
        relative: relative.format(daysUntil(end), 'day'),
      })}
    </p>
  )
}

function PeriodStages({ mode, period }: { mode: EndgameMode; period: Period }) {
  const { t } = useTranslation('page_squads')
  const { namedSquads } = useDatabaseContext().database
  useDataManagerValues(namedSquads)
  const stages = sortStages(period.stages)
  const places = roomsOf(stages)
  // Closed at first. Eight more fights would hide the ones that give a score.
  const earlier = stages.filter(({ kind }) => kind === 'frontier')
  const main = stages.filter(({ kind }) => kind !== 'frontier')
  const list = (stages: typeof main) =>
    stages.map((stage) => (
      <Stage
        key={stage.id}
        places={places.filter((place) => place.stage === stage)}
        mode={mode}
        period={period}
      />
    ))
  return (
    <>
      {list(main)}
      {main.length && earlier.length ? (
        <Collapsible className="mt-6 border-t pt-2">
          <CollapsibleTrigger className="group flex min-h-11 items-center gap-2 rounded-sm font-medium text-primary outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
            {t('endgame.earlier')}
            <ChevronDownIcon
              aria-hidden
              className="size-4 transition-transform group-data-[state=open]:rotate-180"
            />
          </CollapsibleTrigger>
          <CollapsibleContent>{list(earlier)}</CollapsibleContent>
        </Collapsible>
      ) : (
        list(earlier)
      )}
    </>
  )
}

function Stage({
  places,
  mode,
  period,
}: {
  places: RoomPlace[]
  mode: EndgameMode
  period: Period
}) {
  const { t } = useTranslation('page_squads')
  const [{ stage }] = places
  const rule = ruleOf(stage)
  return (
    <section className="mt-6">
      <div className="flex flex-wrap items-baseline gap-x-3 pb-2">
        <h3 className="font-semibold text-heading text-lg">
          {stage.number
            ? t('endgame.stages.frontier', {
                number: stage.number,
                context: String(stage.number),
              })
            : t(`endgame.stages.${stage.kind}`)}
        </h3>
        {rule && (
          <p className="text-muted-foreground text-sm">
            {t(`endgame.rules.${rule}`)}
          </p>
        )}
      </div>
      <ul>
        {places.map((place) => (
          <li key={place.fight.id} className="border-t">
            <FightRow
              mode={mode}
              place={place}
              stages={period.stages}
              room={roomOf(mode, period.id, place.fight)}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}
