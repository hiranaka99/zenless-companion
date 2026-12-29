import { useDataManagerValues } from '@zenless-companion/common/database-ui'
import {
  filterFunction,
  objKeyMap,
  sortFunction,
} from '@zenless-companion/common/util'
import type {
  Raritykey,
  SpecialtyKey,
  WengineKey,
} from '@zenless-companion/zzz/consts'
import { allRaritykeys, allSpecialtyKeys } from '@zenless-companion/zzz/consts'
import { initialWengine } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { getWengineStat } from '@zenless-companion/zzz/stats/wengine'
import { Suspense, useDeferredValue, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LocationOptionsProvider } from '../Character/LocationAutocomplete'
import { CommandBarCount, CommandBarSearch } from '../Components/CommandBar'
import { FilterToggles } from '../Components/FilterToggles'
import { GearDialog } from '../Components/GearDialog'
import { GearMoveOutlet } from '../GearMove'
import { SwapGrid, swapIds, useSwapList } from '../GearMove/SwapGrid'
import { WengineEditor, WengineSelectionModal } from './lazy'
import { SpecialtyFilter } from './SpecialtyFilter'
import { WengineCard } from './WengineCard'
import { useWengineNames } from './WengineTrans'
import {
  normalizeWengineName,
  wengineFilterConfigs,
  wengineSortConfigs,
  wengineSortMap,
} from './wengineSortUtil'

type WengineSwapModalProps = {
  wengineId: string
  onChangeId: (id: string) => void
  wengineTypeKey: SpecialtyKey
  show: boolean
  onClose: () => void
}

function useSwapFilters(wengineTypeKey: SpecialtyKey) {
  const [rarity, setRarity] = useState<Raritykey[]>([...allRaritykeys])
  const [specialty, setWengineType] = useState<SpecialtyKey[]>([wengineTypeKey])
  const [searchTerm, setSearchTerm] = useState('')
  return {
    rarity,
    setRarity,
    specialty,
    setWengineType,
    searchTerm,
    setSearchTerm,
  }
}

export function WengineSwapModal(props: WengineSwapModalProps) {
  const filters = useSwapFilters(props.wengineTypeKey)
  return props.show ? <WengineSwapModalBody {...props} {...filters} /> : null
}

function WengineSwapModalBody({
  wengineId,
  onChangeId,
  wengineTypeKey,
  onClose,
  rarity,
  setRarity,
  specialty,
  setWengineType,
  searchTerm,
  setSearchTerm,
}: WengineSwapModalProps & ReturnType<typeof useSwapFilters>) {
  const { t } = useTranslation(['page_characters', 'page_wengine'])
  const title = t('page_characters:tabEquip.swapWengine')
  const { database } = useDatabaseContext()
  const [newWengineModalShow, setNewWengineModalShow] = useState<boolean>()

  const [editWengineId, setEditWengineId] = useState('')
  function newWengine(wengineKey: WengineKey) {
    setEditWengineId(database.wengines.new(initialWengine(wengineKey)))
  }

  const searchInput = useRef<HTMLInputElement>(null)
  const query = normalizeWengineName(useDeferredValue(searchTerm))
  const names = useWengineNames()

  // Swap accepts compact keys in addition to the displayed names.
  const filters = useMemo(() => wengineFilterConfigs(names, true), [names])
  const sortConfigs = useMemo(() => wengineSortConfigs(names), [names])
  const allWengines = useDataManagerValues(database.wengines)
  const wengineIds = useMemo(() => {
    const filterFunc = filterFunction(
      { specialty, rarity, name: query },
      filters
    )
    return swapIds(
      allWengines,
      wengineId,
      filterFunc,
      sortFunction(wengineSortMap.level, false, sortConfigs)
    )
  }, [specialty, rarity, query, filters, sortConfigs, allWengines, wengineId])

  const totals = useMemo(() => {
    const totals = objKeyMap(allSpecialtyKeys, () => ({ current: 0, total: 0 }))
    const shown = new Set(wengineIds)
    for (const { id, key } of allWengines) {
      const count = totals[getWengineStat(key).type]
      count.total++
      if (shown.has(id)) count.current++
    }
    return totals
  }, [allWengines, wengineIds])

  const { visibleIds, select, loadMore } = useSwapList(
    wengineIds,
    onClose,
    onChangeId
  )

  return (
    <>
      <Suspense fallback={false}>
        {newWengineModalShow !== undefined && (
          <WengineSelectionModal
            show={newWengineModalShow}
            onHide={() => setNewWengineModalShow(false)}
            onSelect={newWengine}
            wengineTypeFilter={wengineTypeKey}
          />
        )}
      </Suspense>
      <Suspense fallback={false}>
        {editWengineId && (
          <WengineEditor
            wengineId={editWengineId}
            onClose={() => setEditWengineId('')}
          />
        )}
      </Suspense>
      <GearDialog
        title={title}
        onClose={onClose}
        initialFocus={searchInput}
        className="sm:max-w-[min(80rem,calc(100%-4rem))]"
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-full sm:w-64">
              <CommandBarSearch
                inputRef={searchInput}
                value={searchTerm}
                onChange={setSearchTerm}
                label={t('page_wengine:wengineName')}
              />
            </div>
            <SpecialtyFilter
              value={specialty}
              onChange={setWengineType}
              totals={totals}
            />
            <FilterToggles
              label={t('page_wengine:subheadings.rank')}
              keys={allRaritykeys}
              value={rarity}
              onChange={setRarity}
            >
              {(key) => key}
            </FilterToggles>
            <Button
              variant="outline"
              onClick={() => setNewWengineModalShow(true)}
              className="sm:ml-auto pointer-coarse:h-11"
            >
              {t('page_wengine:addWengine')}
            </Button>
          </div>
        }
      >
        <div className="mb-3">
          <CommandBarCount
            count={wengineIds.length}
            total={allWengines.length}
            label={t('page_wengine:inventory.wengines', {
              count: allWengines.length,
            })}
          />
        </div>
        <Suspense fallback={<Skeleton className="h-96 w-full bg-card" />}>
          <LocationOptionsProvider>
            <SwapGrid
              ids={visibleIds}
              equippedId={wengineId}
              unequipLabel={t('page_wengine:unequipWengine')}
              onUnequip={() => select('')}
            >
              {(id, selected) => (
                <WengineCard
                  wengineId={id}
                  onEdit={setEditWengineId}
                  onClick={selected ? undefined : select}
                  hideOwner={selected}
                />
              )}
            </SwapGrid>
          </LocationOptionsProvider>
        </Suspense>
        {loadMore && <div className="mt-3">{loadMore}</div>}
        <GearMoveOutlet />
      </GearDialog>
    </>
  )
}
