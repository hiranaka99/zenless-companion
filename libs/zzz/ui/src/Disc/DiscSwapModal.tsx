import { useDataManagerValues } from '@zenless-companion/common/database-ui'
import { ShowingItem } from '@zenless-companion/common/ui'
import { filterFunction } from '@zenless-companion/common/util'
import type { DiscSlotKey } from '@zenless-companion/zzz/consts'
import type { ICachedDisc } from '@zenless-companion/zzz/db'
import {
  useDatabaseContext,
  useDisplayDisc,
} from '@zenless-companion/zzz/db-ui'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import type { DiscFilterOption } from '@zenless-companion/zzz/util'
import {
  discFilterConfigs,
  initialDiscFilterOption,
} from '@zenless-companion/zzz/util'
import { cn } from 'cn'
import { Suspense, useMemo, useReducer } from 'react'
import { useTranslation } from 'react-i18next'
import { FilterDrawerButton } from '../Components/CommandBar'
import { GearDialog } from '../Components/GearDialog'
import { useBelow } from '../Components/useBelow'
import { GearMoveOutlet } from '../GearMove'
import { SwapGrid, swapIds, useSwapList } from '../GearMove/SwapGrid'
import { DiscCardObj } from './DiscCard'
import { DiscFilterPanel } from './DiscFilterDisplay'
import { DiscSortButton, useDiscSort } from './DiscSort'

type DiscSwapModalProps = {
  disc: ICachedDisc | undefined
  onChangeId: (id: string | null) => void
  slotKey: DiscSlotKey
  show: boolean
  onClose: () => void
}

export function DiscSwapModal(props: DiscSwapModalProps) {
  const [changes, filterOptionDispatch] = useReducer(
    (state: Partial<DiscFilterOption>, action: Partial<DiscFilterOption>) => ({
      ...state,
      ...action,
    }),
    {}
  )
  return props.show ? (
    <DiscSwapModalBody
      {...props}
      changes={changes}
      filterOptionDispatch={filterOptionDispatch}
    />
  ) : null
}

function DiscSwapModalBody({
  disc,
  onChangeId,
  slotKey,
  onClose,
  changes,
  filterOptionDispatch,
}: DiscSwapModalProps & {
  changes: Partial<DiscFilterOption>
  filterOptionDispatch: (changes: Partial<DiscFilterOption>) => void
}) {
  const { t } = useTranslation(['page_characters', 'disc', 'ui'])
  const { database } = useDatabaseContext()
  const discId = disc?.id
  const title = t(discId ? 'tabEquip.swapDisc' : 'tabEquip.chooseDisc', {
    slotKey,
  })

  const filterOption = useMemo<DiscFilterOption>(
    () => ({ ...initialDiscFilterOption(), ...changes, slotKeys: [slotKey] }),
    [changes, slotKey]
  )

  const allDiscs = useDataManagerValues(database.discs)
  const totalDiscNum = useMemo(
    () =>
      allDiscs.reduce(
        (count, disc) => count + Number(disc.slotKey === slotKey),
        0
      ),
    [allDiscs, slotKey]
  )
  const compareDiscs = useDiscSort(useDisplayDisc())
  const discIds = useMemo(
    () =>
      swapIds(
        allDiscs,
        discId,
        filterFunction(filterOption, discFilterConfigs),
        compareDiscs
      ),
    [allDiscs, discId, filterOption, compareDiscs]
  )
  const { visibleIds, select, loadMore } = useSwapList(
    discIds,
    onClose,
    onChangeId
  )
  const totalShowing =
    discIds.length !== totalDiscNum
      ? `${discIds.length}/${totalDiscNum}`
      : String(totalDiscNum)

  const narrow = useBelow('lg')
  const filters = (
    <DiscFilterPanel
      allDiscs={allDiscs}
      filterOption={filterOption}
      filterOptionDispatch={filterOptionDispatch}
      filteredIds={discIds}
      disableSlotFilter
    />
  )

  return (
    <GearDialog
      title={title}
      onClose={onClose}
      className="sm:max-w-[min(84rem,calc(100%-4rem))]"
      bodyClassName={cn(
        !narrow &&
          'grid grid-cols-[21rem_minmax(0,1fr)] grid-rows-[minmax(0,1fr)] overflow-hidden sm:p-0'
      )}
    >
      {!narrow && (
        <section
          aria-label={t('disc:discFilter')}
          className="overflow-y-auto overscroll-contain border-r p-6"
        >
          <Suspense fallback={<Skeleton className="h-96 w-full bg-card" />}>
            {filters}
          </Suspense>
        </section>
      )}
      <div
        className={cn(!narrow && 'overflow-y-auto overscroll-contain p-6 pt-4')}
      >
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {narrow && (
            <FilterDrawerButton
              title={t('disc:discFilter')}
              onReset={() => filterOptionDispatch(initialDiscFilterOption())}
            >
              {filters}
            </FilterDrawerButton>
          )}
          <div className="mr-auto text-muted-foreground text-sm">
            <ShowingItem
              numShowing={visibleIds.length}
              total={totalShowing}
              t={t}
              namespace="disc"
            />
          </div>
          <DiscSortButton />
        </div>
        <Suspense fallback={<Skeleton className="h-96 w-full bg-card" />}>
          <SwapGrid
            ids={visibleIds}
            equippedId={discId}
            unequipLabel={t('disc:button.unequipDisc')}
            onUnequip={() => select(null)}
          >
            {(id, selected) => (
              <DiscCardObj
                disc={database.discs.get(id)!}
                onClick={selected ? undefined : select}
              />
            )}
          </SwapGrid>
        </Suspense>
        {loadMore && <div className="mt-3">{loadMore}</div>}
      </div>
      <GearMoveOutlet />
    </GearDialog>
  )
}
