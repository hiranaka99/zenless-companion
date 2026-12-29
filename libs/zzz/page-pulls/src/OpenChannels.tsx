import { itemDefIcon } from '@zenless-companion/zzz/assets/common'
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import { Fragment, useState } from 'react'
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
  channels = [],
  items,
  histories,
}: {
  channels: Channel[] | undefined
  items: Items
  histories: ChannelHistory[]
}) {
  const { t } = useTranslation('page_pulls')
  const [now] = useState(() => Date.now() / 1000)
  if (!channels.length)
    return <p className="text-muted-foreground">{t('now.missing')}</p>
  const sorted = [...channels].sort(
    (a, b) => compareChannelTypes(a.type, b.type) || a.id - b.id
  )
  return (
    <>
      <Balance
        affordable={sorted.flatMap((c) => affordablePulls(c, items) ?? [])}
      />
      <ul className="border-b [&>li:first-child]:border-t-0 [&>li:first-child]:pt-0">
        {groupChannels(sorted, now).map((group) => (
          <ChannelRow
            key={group[0].id}
            group={group}
            affordable={affordablePulls(group[0], items)}
            lastLost={lostToUnfeatured(group[0], sorted, histories)?.itemId}
            now={now}
          />
        ))}
      </ul>
    </>
  )
}

/** What all channels share, so that nobody adds up their pulls. */
function Balance({ affordable }: { affordable: Affordable[] }) {
  const { t, i18n } = useTranslation('page_pulls')
  const tapes = new Map(affordable.map((a) => [a.tapeId, a.tapes]))
  const polychromes = affordable.find(
    (a) => a.polychromes !== undefined
  )?.polychromes
  // Only the tapes that the app knows have a name.
  const parts = [...tapes]
    .filter(([id, count]) =>
      i18n.exists(`page_pulls:now.tape.${id}`, { count })
    )
    .map(([id, count]) => t(`now.tape.${id}`, { count }))
  if (polychromes !== undefined)
    parts.push(t('now.polychromes', { count: polychromes }))
  if (!parts.length) return null
  return (
    <p className="mb-6 text-muted-foreground">
      {getListFormat(i18n.language).format(parts)}
    </p>
  )
}

function ChannelRow({
  group,
  affordable,
  lastLost,
  now,
}: {
  /** Channels that differ only in whom they feature and when they end. */
  group: Channel[]
  affordable: Affordable | undefined
  lastLost: number | undefined
  now: number
}) {
  const { t, i18n } = useTranslation('page_pulls')
  const itemName = useItemName()
  const { type, pullsUntilS, pullsUntilA, selectedBangboo } = group[0]
  const costImage = costImages[type]
  const ends = group.map(({ endsAt }) => {
    const left = timeLeft(endsAt, now)
    if (!left || typeof left === 'string') return left && t(`now.${left}`)
    return t(left.unit === 'days' ? 'now.endsInDays' : 'now.endsInHours', {
      count: left.count,
    })
  })
  const sameEnd = ends.every((end) => end === ends[0])
  const featured = (sameEnd ? [group] : group.map((c) => [c])).map(
    (channels, i) => ({
      key: channels[0].id,
      names: getListFormat(i18n.language).format(
        channels.flatMap(shownItems).map(itemName)
      ),
      end: ends[i],
    })
  )
  return (
    <li className="grid gap-x-8 gap-y-3 border-t py-5 md:grid-cols-2 md:items-center lg:grid-cols-3">
      <div className="flex items-center gap-4 md:max-lg:col-span-2">
        {costImage ? (
          <Portrait image={costImage} rank={RANK_S} className="size-16" />
        ) : (
          group
            .flatMap(shownItems)
            .map((id) => (
              <ItemPortrait
                key={id}
                itemId={id}
                rank={RANK_S}
                className="size-16"
              />
            ))
        )}
        <div className="min-w-0">
          <h2 className="font-semibold text-heading text-lg">
            {channelName(t, type)}
          </h2>
          {featured.map(({ key, names, end }) => (
            <Fragment key={key}>
              {names && (
                <p>
                  {t(selectedBangboo ? 'now.selected' : 'now.featured', {
                    names,
                  })}
                </p>
              )}
              {end && <p className="text-muted-foreground">{end}</p>}
            </Fragment>
          ))}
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
        {lastLost !== undefined && !hasEnded(group[0], now) && (
          <p className="mt-1">
            {t('now.proven', { name: itemName(lastLost) })}
          </p>
        )}
      </div>
      {affordable && (
        <p>
          <span className="font-semibold text-heading">
            {t('now.afford', { count: affordable.pulls })}
          </span>
          {' · '}
          {affordable.pulls < pullsUntilS ? (
            t('now.short', { count: pullsUntilS - affordable.pulls })
          ) : (
            <span className="text-positive">{t('now.enough')}</span>
          )}
        </p>
      )}
    </li>
  )
}

const shownItems = ({ selectedBangboo, featuredS }: Channel) =>
  selectedBangboo ? [selectedBangboo] : featuredS

const hasEnded = ({ endsAt }: Channel, now: number) =>
  timeLeft(endsAt, now) === 'ended'

/** Channels of a type share their counts, unless the data contradicts that. */
function groupChannels(channels: Channel[], now: number) {
  const groups = new Map<string, Channel[]>()
  for (const channel of channels) {
    const { type, pullsUntilS, pullsUntilA, cost, selectedBangboo } = channel
    const key = JSON.stringify([
      type,
      pullsUntilS,
      pullsUntilA,
      cost,
      !!selectedBangboo,
      hasEnded(channel, now),
    ])
    const group = groups.get(key)
    if (group) group.push(channel)
    else groups.set(key, [channel])
  }
  return [...groups.values()]
}
