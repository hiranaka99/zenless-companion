import { useMediaQueryUp } from '@zenless-companion/common/react-util'
import { useInfScroll } from '@zenless-companion/common/ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { Fragment, type ReactNode, useCallback } from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'

// Keep the equipped piece first even if it doesn't match the active filters.
export function swapIds<T extends { id: string }>(
  inventory: readonly T[],
  equippedId: string | undefined,
  matches: (item: T) => boolean,
  compare: (a: T, b: T) => number
) {
  const ids = inventory
    .filter((item) => item.id !== equippedId && matches(item))
    .sort(compare)
    .map((item) => item.id)
  if (equippedId && inventory.some((item) => item.id === equippedId))
    ids.unshift(equippedId)
  return ids
}

const batchSize = { xs: 6, sm: 6, md: 9, lg: 12, xl: 12 }

export function useSwapList<Id extends string | null>(
  ids: string[],
  onClose: () => void,
  onChangeId: (id: Id) => void
) {
  const { numShow, setTriggerElement } = useInfScroll(
    batchSize[useMediaQueryUp()],
    ids.length
  )
  const select = useCallback(
    (id: Id) => {
      // The new piece can suspend the page. Close first so screen readers
      // can reach the swap message even while its sheet loads.
      flushSync(onClose)
      onChangeId(id)
    },
    [onClose, onChangeId]
  )
  return {
    select,
    visibleIds: ids.slice(0, numShow),
    loadMore: numShow < ids.length && (
      <div ref={setTriggerElement}>
        <Skeleton className="h-24 w-full rounded-lg bg-card" />
      </div>
    ),
  }
}

/** The gear that an Agent can have in a slot, with what they have now first. */
export function SwapGrid({
  ids,
  equippedId,
  unequipLabel,
  onUnequip,
  children,
}: {
  ids: string[]
  equippedId?: string
  unequipLabel: string
  onUnequip: () => void
  children: (id: string, selected: boolean) => ReactNode
}) {
  const { t } = useTranslation('disc')
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(18.5rem,100%),1fr))] gap-3">
      {ids.map((id) =>
        id === equippedId ? (
          <div
            key={id}
            className="flex flex-col rounded-lg ring-2 ring-primary"
          >
            {children(id, true)}
            <div className="flex items-center justify-between gap-2 rounded-b-lg bg-card py-1.5 pr-1.5 pl-3">
              <span className="font-medium text-heading text-sm">
                {t('gear.equipped')}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={onUnequip}
                className="pointer-coarse:h-11"
              >
                {unequipLabel}
              </Button>
            </div>
          </div>
        ) : (
          <Fragment key={id}>{children(id, false)}</Fragment>
        )
      )}
    </div>
  )
}
