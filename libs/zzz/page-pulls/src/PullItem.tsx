import { bangbooAsset } from '@zenless-companion/zzz/assets/bangboos'
import { characterSelections } from '@zenless-companion/zzz/assets/characters'
import { wengineThumbnail } from '@zenless-companion/zzz/assets/wengines'
import { cn } from 'cn'
import { useTranslation } from 'react-i18next'
import { type PullItem, pullItem } from './items'

export function useItemName() {
  const { t } = useTranslation([
    'page_pulls',
    'charNames_gen',
    'wengineNames_gen',
  ])
  return (itemId: number) => {
    const item = pullItem(itemId)
    switch (item.kind) {
      case 'agent':
        return t(`charNames_gen:${item.key}`)
      case 'wengine':
        return t(`wengineNames_gen:${item.key}`)
      case 'bangboo':
        return t(`bangboo.${item.id}`)
      case 'unknown':
        return t(`unknown.${item.type}`)
    }
  }
}

function itemImage(item: PullItem) {
  switch (item.kind) {
    case 'agent':
      return characterSelections[item.key]
    case 'wengine':
      return wengineThumbnail(item.key)
    case 'bangboo':
      return item.key && bangbooAsset(item.key, 'icon')
    case 'unknown':
      return undefined
  }
}

const rankSurface: Record<number, string | undefined> = {
  2: 'grad-B',
  3: 'grad-A',
  4: 'grad-S',
}

/** Decoration: the name always stands beside it. */
export function ItemPortrait({
  itemId,
  rank,
  className,
}: {
  itemId: number
  rank: number
  className?: string
}) {
  const image = itemImage(pullItem(itemId))
  return (
    <span
      className={cn(
        'block shrink-0 overflow-hidden rounded-sm bg-muted',
        rankSurface[rank],
        className
      )}
    >
      {image && (
        <img
          src={image}
          alt=""
          loading="lazy"
          className="size-full object-cover object-top"
        />
      )}
    </span>
  )
}
