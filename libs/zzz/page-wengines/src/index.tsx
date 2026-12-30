import {
  useDataEntryBase,
  useDataManagerValues,
} from '@zenless-companion/common/database-ui'
import {
  filterFunction,
  objKeyMap,
  sortFunction,
} from '@zenless-companion/common/util'
import type { SpecialtyKey, WengineKey } from '@zenless-companion/zzz/consts'
import {
  allSpecialtyKeys,
  allWengineRarityKeys,
} from '@zenless-companion/zzz/consts'
import type { IDisplayWengine, WengineSortKey } from '@zenless-companion/zzz/db'
import { initialWengine } from '@zenless-companion/zzz/db'
import {
  useDatabaseContext,
  useInventoryLocked,
} from '@zenless-companion/zzz/db-ui'
import { EmptyState } from '@zenless-companion/zzz/ui/components'
import '@zenless-companion/zzz/i18n/routes'
import { Button } from '@zenless-companion/zzz/kit/button'
import { getWengineStat } from '@zenless-companion/zzz/stats/wengine'
import type { ActiveFilterChip } from '@zenless-companion/zzz/ui/command-bar'
import {
  ActiveFilterChips,
  CommandBar,
  CommandBarCount,
  CommandBarSearch,
  FilterDrawerButton,
} from '@zenless-companion/zzz/ui/command-bar'
import {
  ColumnHeading,
  FilterField,
  GEAR_TABLE_ROW_PX,
  GearViewToggle,
  InventoryGrid,
  InventoryHeading,
  inventoryState,
  SortControl,
  useBelow,
  useGearView,
} from '@zenless-companion/zzz/ui/inventory-grid'
import {
  normalizeWengineName,
  SpecialtyFilter,
  useWengineNames,
  WENGINE_ROW_CARD_HEIGHT_PX,
  WengineRowCard,
  WengineRowTooltip,
  WengineTableRow,
  wengineFilterConfigs,
  wengineSortConfigs,
  wengineSortMap,
  wengineTableColumns,
} from '@zenless-companion/zzz/ui/wengine'
import {
  WengineEditor,
  WengineSelectionModal,
} from '@zenless-companion/zzz/ui/wengine-modals'
import { cn } from 'cn'
import {
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import { useAddedWengine } from './useAddedWengine'
import { useWengineMove } from './useWengineMove'
import WengineFilter, { ownerFilter } from './WengineFilter'

const useWengineQuery = inventoryState('')
const sortKeys = Object.keys(wengineSortMap) as WengineSortKey[]

export default function PageWengine() {
  const phone = useBelow('md')
  const view = useGearView()
  const { t, i18n } = useTranslation([
    'page_wengine',
    'disc',
    'ui',
    'common',
    'charNames_gen',
    'wengineNames_gen',
  ])
  const names = useWengineNames()
  const filterConfigs = useMemo(() => wengineFilterConfigs(names), [names])
  const labels = useMemo(
    () => ({
      names,
      rank: t('disc:rank'),
      specialties: objKeyMap(allSpecialtyKeys, (key) => t(`specialty.${key}`)),
      // Resolve the templates once per locale, outside synchronous scrolling.
      level: t('ui:sortMap.level'),
      phase: t('ui:phase', { skipInterpolation: true }),
      owner: t('card.owner', { skipInterpolation: true }),
      locked: t('card.unlock', { skipInterpolation: true }),
      unlocked: t('card.lock', { skipInterpolation: true }),
      edit: t('card.edit', { skipInterpolation: true }),
    }),
    [names, t]
  )
  const { database } = useDatabaseContext()
  const inventoryLocked = useInventoryLocked()
  const searchInput = useRef<HTMLInputElement>(null)
  const movement = useWengineMove(searchInput)
  const { moveWengine, saveWengine, moveNotice } = movement
  // Keep the filter state after closing, but defer the first import until needed.
  const [newWengineModalShow, setNewWengineModalShow] = useState<boolean>()
  const displayWengine = useDataEntryBase(database.displayWengine)
  // The search field in the header opens the page with a name.
  const { key: visit, state } = useLocation()
  const [searchTerm, setSearchTerm] = useWengineQuery(state?.search)
  const [shownVisit, setShownVisit] = useState(visit)
  if (shownVisit !== visit) {
    setShownVisit(visit)
    if (state?.search) setSearchTerm(state.search)
  }
  const returnFocusId = useRef('')
  const query = normalizeWengineName(useDeferredValue(searchTerm))

  const [selection, setSelection] = useState<{
    id: string
    identity: symbol
  }>()
  // IDs can be reused after deletion or when a different slot takes over.
  const editWengineId =
    selection && database.wengines.identity(selection.id) === selection.identity
      ? selection.id
      : ''
  const editWengine = useCallback(
    (id: string) => {
      if (id) returnFocusId.current = id
      setSelection(
        id ? { id, identity: database.wengines.identity(id) } : undefined
      )
    },
    [database]
  )

  const [newWengineKey, setNewWengineKey] = useState<WengineKey>()
  const addition = useAddedWengine(
    names,
    searchTerm,
    () => setSearchTerm(''),
    movement
  )

  // A new query, filter or sort starts at the first result. Saving, opening
  // an editor and explicitly revealing a copy must keep their own anchors.
  const previousView = useRef({ searchTerm, displayWengine })
  const revealing = addition.target?.reveal
  useEffect(() => {
    const previous = previousView.current
    if (
      previous.searchTerm === searchTerm &&
      previous.displayWengine === displayWengine
    )
      return
    previousView.current = { searchTerm, displayWengine }
    if (!revealing && window.scrollY) window.scrollTo(0, 0)
  }, [searchTerm, displayWengine, revealing])

  const allWengines = useDataManagerValues(database.wengines)
  const totalWengineNum = allWengines.length
  const deferredDisplay = useDeferredValue(displayWengine)
  const { sortType, ascending, matchesFilters } = useMemo(() => {
    const { sortType, ascending, ...filters } = deferredDisplay
    return {
      sortType,
      ascending,
      matchesFilters: filterFunction(filters, filterConfigs),
    }
  }, [deferredDisplay, filterConfigs])
  const nameLocale = sortType === 'name' ? i18n.language : undefined
  const sortConfigs = useMemo(
    () => wengineSortConfigs(names, nameLocale),
    [names, nameLocale]
  )
  const sorted = useMemo(
    () =>
      [...allWengines].sort(
        sortFunction(wengineSortMap[sortType], ascending, sortConfigs)
      ),
    [allWengines, sortConfigs, sortType, ascending]
  )
  const filtered = useMemo(
    () => sorted.filter(matchesFilters),
    [sorted, matchesFilters]
  )
  const matchesSearch = useMemo(
    () => (query ? filterFunction({ name: query }, filterConfigs) : undefined),
    [query, filterConfigs]
  )
  const wengines = useMemo(
    () => (matchesSearch ? filtered.filter(matchesSearch) : filtered),
    [filtered, matchesSearch]
  )
  // Only specialty counts are visible in the command bar. The rest are
  // computed by WengineFilter when the drawer mounts.
  const specialtyTotals = useMemo(() => {
    const totals = objKeyMap(allSpecialtyKeys, () => 0)
    for (const { key } of allWengines) totals[getWengineStat(key).type]++
    return totals
  }, [allWengines])
  const counts = useMemo(() => {
    const counts = objKeyMap(allSpecialtyKeys, (key) => ({
      current: 0,
      total: specialtyTotals[key],
    }))
    for (const { key } of wengines) counts[getWengineStat(key).type].current++
    return counts
  }, [specialtyTotals, wengines])

  function resetFilters() {
    database.displayWengine.set({ action: 'reset' })
  }
  const clearSearch = () => {
    setSearchTerm('')
    searchInput.current?.focus()
  }
  const clearAll = () => {
    resetFilters()
    clearSearch()
  }

  useEffect(() => {
    if (!inventoryLocked) return
    setNewWengineKey(undefined)
    setNewWengineModalShow(undefined)
    if (editWengineId) editWengine('')
  }, [inventoryLocked, editWengineId, editWengine])
  useEffect(() => {
    const id = returnFocusId.current
    if (!id || editWengineId || wengines.some((item) => item.id === id)) return
    returnFocusId.current = ''
    if (document.activeElement === document.body)
      (searchInput.current ?? addition.addButton.current)?.focus()
  }, [editWengineId, wengines, addition.addButton])

  const initial = newWengineKey
    ? initialWengine(newWengineKey)
    : database.wengines.get(editWengineId)
  const closeEditor = () => {
    if (newWengineKey) setNewWengineKey(undefined)
    else editWengine('')
  }

  const allSpecialtiesRef = useRef<HTMLButtonElement>(null)
  const chips = useMemo(() => {
    const {
      specialty,
      rarity,
      locked,
      showEquipped,
      showInventory,
      locations,
    } = displayWengine
    const chips: ActiveFilterChip[] = []
    if (specialty.length !== allSpecialtyKeys.length) {
      const names = specialty.map((s) => t(`specialty.${s}`)).join(', ')
      chips.push({
        key: 'specialty',
        label: names,
        removeLabel: t('specialty.remove', { names }),
        onDelete: () => {
          database.displayWengine.set({ specialty: [...allSpecialtyKeys] })
          const next = allSpecialtiesRef.current ?? searchInput.current
          next?.focus()
        },
      })
    }
    function drawerChip(
      key: string,
      label: string,
      reset: () => Partial<IDisplayWengine>
    ) {
      chips.push({
        key,
        label,
        removeLabel: t('inventory.removeFilter', { label }),
        onDelete: () => {
          database.displayWengine.set(reset())
          searchInput.current?.focus()
        },
      })
    }
    if (rarity.length !== allWengineRarityKeys.length)
      drawerChip(
        'rarity',
        t('disc:chips.rarity', { value: rarity.join(', ') }),
        () => ({ rarity: [...allWengineRarityKeys] })
      )
    if (locked.length === 1)
      drawerChip(
        'locked',
        t(
          locked[0] === 'locked'
            ? 'disc:chips.lockedOnly'
            : 'disc:chips.unlockedOnly'
        ),
        () => ({ locked: ['locked', 'unlocked'] })
      )
    if (!showInventory)
      drawerChip('inventory', t('disc:chips.hideInventory'), () => ({
        showInventory: true,
      }))
    if (!showEquipped && !locations.length)
      drawerChip('equipped', t('disc:chips.hideEquipped'), () =>
        ownerFilter([])
      )
    if (!showEquipped)
      locations.forEach((lk) =>
        drawerChip(
          `loc:${lk}`,
          t('disc:inventory.owners', {
            owners: t(`charNames_gen:${lk}`),
          }),
          () => ownerFilter(locations.filter((l) => l !== lk))
        )
      )
    return chips
  }, [database, displayWengine, t])
  const noMatches = totalWengineNum > 0 && wengines.length === 0
  const countProps = {
    count: wengines.length,
    total: totalWengineNum,
    label: t('inventory.wengines', { count: totalWengineNum }),
  }

  const specialtyFilter = {
    value: displayWengine.specialty,
    onChange: (specialty: SpecialtyKey[]) =>
      database.displayWengine.set({ specialty }),
    totals: counts,
  }
  const grid = {
    tooltip: WengineRowTooltip,
    items: wengines,
    onCardFocus: (id: string) => {
      returnFocusId.current = id
    },
    target: addition.target,
  }
  const card = {
    locked: inventoryLocked,
    labels,
    onEdit: editWengine,
    onMove: moveWengine,
  }
  const sortedByHeading =
    view === 'table' && ['name', 'level'].includes(displayWengine.sortType)
  const heading = {
    value: displayWengine.sortType,
    ascending: displayWengine.ascending,
    onChange: (sort: Partial<IDisplayWengine>) =>
      database.displayWengine.set(sort),
  }

  const addButton = (
    <Button
      ref={addition.addButton}
      disabled={inventoryLocked}
      onClick={() => {
        addition.dismiss()
        setNewWengineModalShow(true)
      }}
      size={totalWengineNum ? 'default' : 'lg'}
      className="pointer-coarse:min-h-11"
    >
      {t('addWengine')}
    </Button>
  )
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Alt+U undoes a move from any control on the page.
    <div
      onKeyDown={(event) => {
        if (
          movement.undo &&
          !initial &&
          !newWengineModalShow &&
          !event.repeat &&
          event.altKey &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.shiftKey &&
          event.code === 'KeyU' &&
          !(event.target as HTMLElement).closest('[role="dialog"]')
        ) {
          event.preventDefault()
          movement.undo.run()
        }
      }}
      className="flex flex-col gap-3 [&_[data-index]:focus]:outline-2 [&_[data-index]:focus]:outline-ring [&_[data-index]:focus]:outline-offset-2"
      style={{
        // Leave room to scroll the last card above Undo and the back-to-top button.
        paddingBottom: wengines.length ? WENGINE_ROW_CARD_HEIGHT_PX : 0,
      }}
    >
      <Suspense fallback={false}>
        {!inventoryLocked && newWengineModalShow !== undefined && (
          <WengineSelectionModal
            show={newWengineModalShow}
            onHide={() => setNewWengineModalShow(false)}
            onSelect={setNewWengineKey}
          />
        )}
      </Suspense>
      <Suspense fallback={false}>
        {!inventoryLocked && initial && (
          <WengineEditor
            key={initial.id}
            initial={initial}
            onSave={(draft) => {
              const id = saveWengine(draft)
              if (!id) return
              if (!draft.id) addition.announce(id)
              else if (
                !matchesFilters(draft) ||
                (matchesSearch && !matchesSearch(draft))
              )
                addition.announce(id, 'edited')
              closeEditor()
            }}
            onClose={closeEditor}
          />
        )}
      </Suspense>
      <InventoryHeading page="wengines">
        {!!totalWengineNum && addButton}
        {addition.notice}
      </InventoryHeading>
      {!!totalWengineNum && (
        <CommandBar
          chips={
            <ActiveFilterChips
              chips={chips}
              onClearAll={noMatches ? undefined : clearAll}
            />
          }
        >
          <div className="min-w-0 flex-1 md:min-w-52 md:max-w-60">
            <CommandBarSearch
              value={searchTerm}
              onChange={setSearchTerm}
              label={t('wengineName')}
              inputRef={searchInput}
              clear={{
                label: t('inventory.clearSearch'),
                onClick: clearSearch,
              }}
            />
          </div>
          {!phone && (
            <SpecialtyFilter
              {...specialtyFilter}
              allButtonRef={allSpecialtiesRef}
            />
          )}
          <FilterDrawerButton
            title={t('wengineFilterTitle')}
            count={<CommandBarCount {...countProps} />}
            onReset={resetFilters}
          >
            {phone && searchTerm && (
              <div className="mb-4 flex items-center gap-2">
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  {t('wengineName')} <strong>{searchTerm}</strong>
                </span>
                <Button
                  variant="outline"
                  onClick={() => setSearchTerm('')}
                  className="pointer-coarse:h-11"
                >
                  {t('inventory.clearSearch')}
                </Button>
              </div>
            )}
            <WengineFilter wengines={wengines}>
              {phone && (
                <FilterField label={t('specialty.label')}>
                  <SpecialtyFilter {...specialtyFilter} showTotals />
                </FilterField>
              )}
            </WengineFilter>
          </FilterDrawerButton>
          <div className="flex items-center flex-wrap justify-end gap-2 max-md:w-full md:ml-auto">
            <div
              className={cn(
                'mr-auto md:mr-1',
                // The tab above has the total.
                wengines.length === totalWengineNum && 'sr-only'
              )}
            >
              <CommandBarCount {...countProps} />
            </div>
            <SortControl
              sortKeys={sortKeys}
              value={displayWengine.sortType}
              onChange={(sortType) => database.displayWengine.set({ sortType })}
              ascending={displayWengine.ascending}
              onChangeAsc={
                sortedByHeading
                  ? undefined
                  : (ascending) => database.displayWengine.set({ ascending })
              }
            />
            <GearViewToggle />
          </div>
        </CommandBar>
      )}
      {!initial && !newWengineModalShow && addition.hasMoveNotice && moveNotice}
      {!wengines.length ? (
        <EmptyState
          title={noMatches ? t('inventory.noMatches') : t('inventory.empty')}
        >
          {noMatches ? (
            <Button
              variant="outline"
              size="lg"
              className="pointer-coarse:min-h-11"
              onClick={clearAll}
            >
              {t('ui:clearAll')}
            </Button>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row">
              <span className="sr-only">
                <CommandBarCount {...countProps} />
              </span>
              {addButton}
              <Button
                asChild
                size="lg"
                variant="outline"
                className="pointer-coarse:min-h-11"
              >
                <a href="#/settings">{t('disc:inventory.import')}</a>
              </Button>
            </div>
          )}
        </EmptyState>
      ) : view === 'table' ? (
        <InventoryGrid
          {...grid}
          key="table"
          cardHeight={GEAR_TABLE_ROW_PX}
          table={{
            label: t('disc:gear.wengines'),
            columns: wengineTableColumns,
            minWidth: 'min-w-[76rem]',
            head: (
              <>
                {phone && <ColumnHeading>{t('disc:rank')}</ColumnHeading>}
                <ColumnHeading sort={{ ...heading, key: 'name' }}>
                  {t('disc:gear.name')}
                </ColumnHeading>
                <ColumnHeading>{t('specialty.label')}</ColumnHeading>
                <ColumnHeading sort={{ ...heading, key: 'level' }}>
                  {t('ui:sortMap.level')}
                </ColumnHeading>
                <ColumnHeading>{t('disc:gear.phase')}</ColumnHeading>
                <ColumnHeading>{t('disc:gear.baseStat')}</ColumnHeading>
                <ColumnHeading>{t('disc:gear.advancedStat')}</ColumnHeading>
                <ColumnHeading>{t('disc:gear.owner')}</ColumnHeading>
                <ColumnHeading>
                  <span className="sr-only">{t('disc:gear.actions')}</span>
                </ColumnHeading>
              </>
            ),
          }}
          renderCard={(wengine, imagePriority) => (
            <WengineTableRow
              phone={phone}
              {...card}
              imagePriority={imagePriority}
              wengine={wengine}
            />
          )}
        />
      ) : (
        <InventoryGrid
          {...grid}
          key="cards"
          cardHeight={WENGINE_ROW_CARD_HEIGHT_PX}
          renderCard={(wengine, imagePriority) => (
            <WengineRowCard
              {...card}
              imagePriority={imagePriority}
              wengine={wengine}
            />
          )}
        />
      )}
    </div>
  )
}
