import { Button } from '@zenless-companion/zzz/kit/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@zenless-companion/zzz/kit/popover'
import { cn } from 'cn'
import { InfoIcon } from 'lucide-react'
import { memo, useId, useRef, useState } from 'react'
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
  highest,
}: {
  histories: ChannelHistory[]
  highest: number
}) {
  return histories.map((history) => (
    <Channel key={history.channelType} history={history} highest={highest} />
  ))
}

const PAGE_SIZE = 12

function Channel({
  history,
  highest,
}: {
  history: ChannelHistory
  highest: number
}) {
  const { t } = useTranslation('page_pulls')
  const { channelType, pulls, sRanks, sinceS, average } = history
  const format = useFormat()
  const titleId = useId()
  const [limit, setLimit] = useState(PAGE_SIZE)
  const expanded = limit > PAGE_SIZE
  const showsAll = limit >= sRanks.length
  const toggle = useRef<HTMLButtonElement>(null)
  const collapse = () => {
    setLimit(PAGE_SIZE)
    toggle.current?.focus()
  }
  return (
    <section
      aria-labelledby={titleId}
      className="grid gap-x-8 gap-y-4 border-t py-6 first:border-t-0 first:pt-0 lg:grid-cols-[17rem_minmax(0,1fr)]"
    >
      <div>
        <div className="flex items-center gap-1">
          <h2 id={titleId} className="font-semibold text-heading text-lg">
            {channelName(t, channelType)}
          </h2>
          {!!sRanks.length && <CountInfo history={history} />}
        </div>
        {average && (
          <p className="my-2 font-display text-4xl text-muted-foreground leading-none">
            <Trans
              t={t}
              i18nKey="history.average"
              values={{ average: format.average(average.pulls) }}
              components={{ n: <span className="text-heading" /> }}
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
            {sRanks.slice(0, limit).map((sRank) => (
              <SRankColumn
                key={sRank.pull.id}
                sRank={sRank}
                shortDate={format.shortDate}
                highest={highest}
              />
            ))}
          </ol>
          {sRanks.length > PAGE_SIZE && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                ref={toggle}
                variant="outline"
                className="max-md:h-11"
                aria-expanded={expanded}
                onClick={
                  showsAll ? collapse : () => setLimit(limit + PAGE_SIZE)
                }
              >
                {showsAll
                  ? t('history.showFewer')
                  : limit + PAGE_SIZE >= sRanks.length
                    ? t('history.showAll', { count: sRanks.length })
                    : t('history.showNext', { count: PAGE_SIZE })}
              </Button>
              {expanded && !showsAll && (
                <Button
                  variant="outline"
                  className="max-md:h-11"
                  aria-expanded
                  onClick={collapse}
                >
                  {t('history.showFewer')}
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

/** What the numbers and marks of a channel mean, as far as it has them. */
function CountInfo({
  history: { channelType, sRanks, average },
}: {
  history: ChannelHistory
}) {
  const { t } = useTranslation('page_pulls')
  const label = t('history.info.label', {
    channel: channelName(t, channelType),
  })
  const hasTook = (type: Took['type']) =>
    sRanks.some(({ took }) => took.type === type)
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={label}
          className="-my-2 text-muted-foreground pointer-coarse:size-11"
        >
          <InfoIcon />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        collisionPadding={16}
        aria-label={label}
        className="grid w-80 max-w-[calc(100vw-2rem)] gap-2 text-sm"
      >
        <p>{t('history.info.intro')}</p>
        {average && (
          <p>{t('history.info.average', { count: average.sRanks })}</p>
        )}
        {hasTook('atLeast') && <p>{t('history.info.atLeast')}</p>}
        {hasTook('unknown') && <p>{t('history.info.gap')}</p>}
        {channelType > 100 && <p>{t('history.info.rerun')}</p>}
      </PopoverContent>
    </Popover>
  )
}

const BAR_HEIGHT = 64

const SRankColumn = memo(function SRankColumn({
  sRank: { pull, took },
  shortDate,
  highest,
}: {
  sRank: SRank
  shortDate: (time: number) => string
  highest: number
}) {
  const itemName = useItemName()
  const tookText = useTookText()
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
})
