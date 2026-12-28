import { itemDefIcon } from '@zenless-companion/zzz/assets/common'
import { SectionHeading } from '@zenless-companion/zzz/kit/page'
import { useId, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { channelName } from './channelName'
import { ItemPortrait, Portrait, useItemName } from './PullItem'
import {
  type Affordable,
  affordablePulls,
  type Channel,
  type ChannelHistory,
  compareChannelTypes,
  lostToUnfeatured,
  POLYCHROMES_PER_TAPE,
  RANK_S,
  timeLeft,
} from './pulls'

type Items = Parameters<typeof affordablePulls>[1]

/** The permanent channels show what their pulls cost, not whom they feature. */
const costImages: Record<number, string | undefined> = {
  1: itemDefIcon('masterTape'),
  5: itemDefIcon('boopon'),
}

export function OpenChannels({
  channels,
  items,
  histories,
}: {
  channels: Channel[] | undefined
  items: Items
  histories: ChannelHistory[]
}) {
  const { t } = useTranslation('page_pulls')
  const titleId = useId()
  const [now] = useState(() => Date.now() / 1000)
  const sorted =
    channels &&
    [...channels].sort(
      (a, b) => compareChannelTypes(a.type, b.type) || a.id - b.id
    )
  const sharesPolychromes = sorted?.some(
    (channel) => affordablePulls(channel, items)?.polychromes
  )
  return (
    <section aria-labelledby={titleId}>
      <SectionHeading id={titleId}>{t('now.title')}</SectionHeading>
      {sorted?.length ? (
        <ul className="mt-3 border-b">
          {sorted.map((channel) => (
            <ChannelRow
              key={channel.id}
              channel={channel}
              affordable={affordablePulls(channel, items)}
              lastLost={lostToUnfeatured(channel, sorted, histories)?.itemId}
              now={now}
            />
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-muted-foreground">{t('now.missing')}</p>
      )}
      {sharesPolychromes && (
        <p className="mt-3 text-muted-foreground text-sm">
          {t('now.shared', { cost: POLYCHROMES_PER_TAPE })}
        </p>
      )}
    </section>
  )
}

function ChannelRow({
  channel,
  affordable,
  lastLost,
  now,
}: {
  channel: Channel
  affordable: Affordable | undefined
  lastLost: number | undefined
  now: number
}) {
  const { t, i18n } = useTranslation('page_pulls')
  const itemName = useItemName()
  const { type, pullsUntilS, pullsUntilA, featuredS, selectedBangboo } = channel
  const left = timeLeft(channel.endsAt, now)
  const shown = selectedBangboo ? [selectedBangboo] : featuredS
  const costImage = costImages[type]
  const names = new Intl.ListFormat(i18n.language).format(shown.map(itemName))
  return (
    <li className="grid gap-x-8 gap-y-3 border-t py-5 md:grid-cols-2 md:items-center lg:grid-cols-3">
      <div className="flex items-center gap-4 md:max-lg:col-span-2">
        {costImage ? (
          <Portrait image={costImage} rank={RANK_S} className="size-16" />
        ) : (
          shown.map((id) => (
            <ItemPortrait
              key={id}
              itemId={id}
              rank={RANK_S}
              className="size-16"
            />
          ))
        )}
        <div className="min-w-0">
          <h3 className="font-semibold text-heading text-lg">
            {channelName(t, type)}
          </h3>
          {!!shown.length && (
            <p>
              {t(selectedBangboo ? 'now.selected' : 'now.featured', { names })}
            </p>
          )}
          {left && (
            <p className="text-muted-foreground">
              {typeof left === 'string'
                ? t(`now.${left}`)
                : t(
                    left.unit === 'days' ? 'now.endsInDays' : 'now.endsInHours',
                    { count: left.count }
                  )}
            </p>
          )}
        </div>
      </div>
      <div>
        <p className="font-display text-4xl text-muted-foreground leading-none md:text-5xl">
          <Trans
            t={t}
            i18nKey="now.untilS"
            count={pullsUntilS}
            components={{ n: <span className="text-heading" /> }}
          />
        </p>
        <p className="mt-2 text-muted-foreground">
          {t('now.untilA', { count: pullsUntilA })}
        </p>
        {lastLost !== undefined && left !== 'ended' && (
          <p className="mt-1">
            {t('now.proven', { name: itemName(lastLost) })}
          </p>
        )}
      </div>
      {affordable && (
        <Affordability affordable={affordable} pullsUntilS={pullsUntilS} />
      )}
    </li>
  )
}

function Affordability({
  affordable: { pulls, tapeId, tapes, polychromes },
  pullsUntilS,
}: {
  affordable: Affordable
  pullsUntilS: number
}) {
  const { t, i18n } = useTranslation('page_pulls')
  const parts: string[] = []
  // Only the tapes that the app knows have a name.
  if (i18n.exists(`page_pulls:now.tape.${tapeId}`, { count: tapes }))
    parts.push(t(`now.tape.${tapeId}`, { count: tapes }))
  if (polychromes !== undefined)
    parts.push(t('now.polychromes', { count: polychromes }))
  const missing = pullsUntilS - pulls
  return (
    <div>
      <p className="font-semibold text-heading">
        {t('now.afford', { count: pulls })}
      </p>
      <p className={missing > 0 ? undefined : 'text-positive'}>
        {missing > 0 ? t('now.short', { count: missing }) : t('now.enough')}
      </p>
      {!!parts.length && (
        <p className="text-muted-foreground">
          {new Intl.ListFormat(i18n.language).format(parts)}
        </p>
      )}
    </div>
  )
}
