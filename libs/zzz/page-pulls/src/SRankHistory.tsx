import { Button } from '@zenless-companion/zzz/kit/button'
import { SectionHeading } from '@zenless-companion/zzz/kit/page'
import { cn } from 'cn'
import { useId, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { channelName } from './channelName'
import { ItemPortrait, useItemName } from './PullItem'
import type { ChannelHistory, SRank, Took } from './pulls'
import { useFormat } from './useFormat'

export function useTookText() {
  const { t } = useTranslation('page_pulls')
  return (took: Took) => {
    if (took.type === 'unknown') return t('history.tookUnknown')
    const { type, count } = took
    return t(type === 'exact' ? 'history.took' : 'history.tookAtLeast', {
      count,
    })
  }
}

export function SRankHistory({
  histories,
  wasRead,
}: {
  histories: ChannelHistory[]
  /** ZZZ-Fetcher read the history, even if it held no pulls. */
  wasRead: boolean
}) {
  const { t } = useTranslation('page_pulls')
  const titleId = useId()
  // One scale for all, so that bars compare across the channels too.
  const highest = Math.max(
    ...histories.flatMap(({ sRanks }) =>
      sRanks.map(({ took }) => (took.type === 'unknown' ? 0 : took.count))
    ),
    1
  )
  const hasTook = (type: Took['type']) =>
    histories.some(({ sRanks }) =>
      sRanks.some(({ took }) => took.type === type)
    )
  return (
    <section aria-labelledby={titleId}>
      <SectionHeading id={titleId}>{t('history.title')}</SectionHeading>
      {histories.length ? (
        <>
          <div className="mt-1 max-w-prose text-muted-foreground">
            <p>{t('history.intro')}</p>
            {hasTook('atLeast') && <p>{t('history.atLeast')}</p>}
            {hasTook('unknown') && <p>{t('history.gap')}</p>}
            {histories.some(({ channelType }) => channelType > 100) && (
              <p>{t('history.rerun')}</p>
            )}
          </div>
          {histories.map((history) => (
            <Channel
              key={history.channelType}
              history={history}
              highest={highest}
            />
          ))}
        </>
      ) : (
        <p className="mt-2 max-w-prose text-muted-foreground">
          {t(wasRead ? 'history.empty' : 'history.setting')}
        </p>
      )}
    </section>
  )
}

/** S-Ranks shown before asking for the rest. */
const COLLAPSED = 12

function Channel({
  history: { channelType, pulls, sRanks, sinceS, average },
  highest,
}: {
  history: ChannelHistory
  highest: number
}) {
  const { t } = useTranslation('page_pulls')
  const format = useFormat()
  const titleId = useId()
  const [showsAll, setShowsAll] = useState(false)
  return (
    <section
      aria-labelledby={titleId}
      className="mt-4 grid gap-x-8 gap-y-4 border-t py-5 lg:grid-cols-[17rem_minmax(0,1fr)]"
    >
      <div>
        <h3 id={titleId} className="font-semibold text-heading text-lg">
          {channelName(t, channelType)}
        </h3>
        {average && (
          <p>
            <Trans
              t={t}
              i18nKey="history.average"
              count={average.sRanks}
              values={{ average: format.average(average.pulls) }}
              components={{
                n: <strong className="font-semibold text-heading" />,
              }}
            />
          </p>
        )}
        <p>
          {sRanks.length
            ? t('history.sinceS', { count: sinceS })
            : t('history.noS')}
        </p>
        <p className="text-muted-foreground">
          {t('history.count', {
            count: pulls.length,
            date: format.date(pulls[pulls.length - 1].time),
          })}
        </p>
      </div>
      {!!sRanks.length && (
        <div>
          {/* Wide enough for "Sleepwalkerboo" on one line. */}
          <ol
            aria-labelledby={titleId}
            className="grid grid-cols-[repeat(auto-fill,minmax(6.25rem,1fr))] gap-x-2 gap-y-5"
          >
            {sRanks.slice(0, showsAll ? undefined : COLLAPSED).map((sRank) => (
              <SRankColumn
                key={sRank.pull.id}
                sRank={sRank}
                highest={highest}
              />
            ))}
          </ol>
          {sRanks.length > COLLAPSED && (
            <Button
              variant="outline"
              className="mt-4 max-md:h-11"
              aria-expanded={showsAll}
              onClick={() => setShowsAll(!showsAll)}
            >
              {showsAll
                ? t('history.showFewer')
                : t('history.showAll', { count: sRanks.length })}
            </Button>
          )}
        </div>
      )}
    </section>
  )
}

const BAR_HEIGHT = 64

function SRankColumn({
  sRank: { pull, took },
  highest,
}: {
  sRank: SRank
  highest: number
}) {
  const itemName = useItemName()
  const tookText = useTookText()
  const { shortDate } = useFormat()
  const count = took.type === 'unknown' ? undefined : took.count
  return (
    <li className="flex min-w-0 flex-col items-center text-center text-[0.8125rem]">
      <span className="sr-only">{tookText(took)}</span>
      <span
        aria-hidden
        className="flex flex-col items-center justify-end"
        style={{ height: BAR_HEIGHT + 28 }}
      >
        <span className="font-semibold text-base text-heading">
          {count ?? '?'}
          {took.type === 'atLeast' && '+'}
        </span>
        <span
          className={cn(
            'mt-1 w-5 rounded-t-sm bg-rank-s',
            took.type === 'atLeast' && 'opacity-50'
          )}
          style={{ height: ((count ?? 0) / highest) * BAR_HEIGHT }}
        />
      </span>
      <ItemPortrait itemId={pull.itemId} rank={pull.rank} className="size-14" />
      <span className="mt-1.5 w-full hyphens-auto wrap-break-word leading-tight">
        {itemName(pull.itemId)}
      </span>
      <span className="text-muted-foreground">{shortDate(pull.time)}</span>
    </li>
  )
}
