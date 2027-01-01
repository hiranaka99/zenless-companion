import { itemDefIcon } from '@zenless-companion/zzz/assets/common'
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import { useState } from 'react'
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
  const { t } = useTranslation('page_pulls')
  const itemName = useItemName()
  const { type, pullsUntilS, pullsUntilA } = group[0]
  return (
    <li className="grid gap-x-8 gap-y-3 border-t py-5 md:grid-cols-2 md:items-center lg:grid-cols-3">
      <div className="grid gap-3 md:max-lg:col-span-2">
        <h2 className="font-semibold text-heading text-lg">
          {channelName(t, type)}
        </h2>
        {group.map((channel) => (
          <ChannelItems key={channel.id} channel={channel} now={now} />
        ))}
        {/* A group ends as a whole, so this needs no repeating. */}
        {hasEnded(group[0], now) && (
          <p className="text-muted-foreground">{t('now.ended')}</p>
        )}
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

/** Each image beside its own name and end. */
function ChannelItems({ channel, now }: { channel: Channel; now: number }) {
  const { t } = useTranslation('page_pulls')
  const itemName = useItemName()
  const { type, selectedBangboo, featuredS, endsAt } = channel
  const costImage = costImages[type]
  const items = selectedBangboo ? [selectedBangboo] : featuredS
  const left = timeLeft(endsAt, now)
  const end =
    left &&
    left !== 'ended' &&
    (typeof left === 'string'
      ? t(`now.${left}`)
      : t(left.unit === 'days' ? 'now.endsInDays' : 'now.endsInHours', {
          count: left.count,
        }))
  // A channel that features nobody still shows its cost and end.
  return (items.length ? items : [undefined]).map((id) => (
    <div key={id ?? 'none'} className="flex items-center gap-4">
      {costImage ? (
        <Portrait image={costImage} rank={RANK_S} className="size-16" />
      ) : (
        id !== undefined && (
          <ItemPortrait itemId={id} rank={RANK_S} className="size-16" />
        )
      )}
      <div className="min-w-0">
        {id !== undefined && (
          <p>
            {t(selectedBangboo ? 'now.selected' : 'now.featured', {
              names: itemName(id),
            })}
          </p>
        )}
        {end && <p className="text-muted-foreground">{end}</p>}
      </div>
    </div>
  ))
}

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
