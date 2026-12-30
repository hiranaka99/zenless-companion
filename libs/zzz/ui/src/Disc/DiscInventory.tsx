import { objKeyMap } from '@zenless-companion/common/util'
import {
  allCharacterKeys,
  allDiscMainStatKeys,
  allDiscRarityKeys,
  allDiscSetKeys,
  allDiscSlotKeys,
  allDiscSubStatKeys,
} from '@zenless-companion/zzz/consts'
import type { ICachedDisc } from '@zenless-companion/zzz/db'
import {
  useDatabaseContext,
  useDisplayDisc,
  useInventoryDiscs,
  useInventoryLocked,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { StatLabel } from '@zenless-companion/zzz/svgicons/stat'
import type { DiscFilterOption } from '@zenless-companion/zzz/util'
import {
  discFilter,
  initialDiscFilterOption,
} from '@zenless-companion/zzz/util'
import { cn } from 'cn'
import {
  memo,
  type ReactNode,
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import type { ActiveFilterChip } from '../Components'
import {
  ActiveFilterChips,
  ColumnHeading,
  CommandBar,
  CommandBarCount,
  CommandBarSearch,
  EmptyState,
  FilterDrawerButton,
  GearViewToggle,
  InventoryGrid,
  inventoryState,
  useGearView,
} from '../Components'
import { GEAR_TABLE_ROW_PX } from '../Components/GearCard'
import { useBelow } from '../Components/useBelow'
import {
  DiscFilterPanel,
  DiscMainStatFilter,
  DiscSlotFilter,
  useDiscFilterTotals,
} from './DiscFilterDisplay'
import {
  DISC_ROW_CARD_HEIGHT_PX,
  DiscRowCard,
  DiscRowTooltip,
  DiscTableRow,
  discTableColumns,
} from './DiscRowCard'
import { DiscSetFilter, FilterPopover } from './DiscSetPicker'
import { DiscSortButton, useDiscSort } from './DiscSort'
import {
  type DiscInventoryLabels,
  DiscSetName,
  useDiscInventoryLabels,
} from './DiscTrans'
import { discStatName } from './discStats'
import { useDiscMove } from './useDiscMove'

// Popovers mount their children on open. Keep the counting hook inside
// that boundary so a closed filter never scans the inventory.
function FilterTotals({
  children,
  ...input
}: Parameters<typeof useDiscFilterTotals>[0] & {
  children: (totals: ReturnType<typeof useDiscFilterTotals>) => ReactNode
}) {
  const totals = useDiscFilterTotals(input)
  return children(totals)
}

const statWords = objKeyMap(
  [...allDiscMainStatKeys, ...allDiscSubStatKeys],
  (key) => discStatName(key).toLowerCase()
)

/** Whether every word of the query starts a word that describes the disc. */
function useDiscSearch(search: string, { names, slots }: DiscInventoryLabels) {
  const { t } = useTranslation('charNames_gen')
  const labels = useMemo(
    () => ({
      sets: objKeyMap(allDiscSetKeys, (key) => names[key].toLowerCase()),
      slots: objKeyMap(allDiscSlotKeys, (key) => slots[key].toLowerCase()),
      owners: objKeyMap(allCharacterKeys, (key) => t(key).toLowerCase()),
    }),
    [names, slots, t]
  )
  const query = useDeferredValue(search)
  return useMemo(() => {
    const words = query
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean)
      .map((word) => ` ${word}`)
    if (!words.length) return
    return ({
      setKey,
      slotKey,
      mainStatKey,
      location,
      substats,
    }: ICachedDisc) => {
      const owner = location && labels.owners[location]
      const text = ` ${labels.sets[setKey]} ${labels.slots[slotKey]} ${statWords[mainStatKey]} ${owner}`
      return words.every(
        (word) =>
          text.includes(word) ||
          substats.some(
            ({ key, upgrades }) =>
              key && upgrades && ` ${statWords[key]}`.includes(word)
          )
      )
    }
  }, [query, labels])
}

const useDiscQuery = inventoryState('')

export type DiscInventoryProps = {
  onAdd?: () => void
  onEdit?: (id: string) => void
  /** Shows a checkbox on each disc */
  selection?: DiscSelection
  /** Stays in view below the command bar's controls */
  selectionBar?: (
    hidden: number,
    showing: boolean,
    toggle: () => void
  ) => ReactNode
}

export type DiscSelection = {
  ids: ReadonlySet<string>
  onSelect: (id: string, selected: boolean) => void
}

export const DiscInventory = memo(function DiscInventory({
  onAdd,
  onEdit,
  selection,
  selectionBar,
}: DiscInventoryProps) {
  const { t } = useTranslation([
    'disc',
    'ui',
    'discNames_gen',
    'charNames_gen',
    'common',
  ])
  const { database } = useDatabaseContext()
  const labels = useDiscInventoryLabels()
  const locked = useInventoryLocked()
  const { moveDisc, moveNotice } = useDiscMove()
  const phone = useBelow('md')
  const view = useGearView()
  const searchInput = useRef<HTMLInputElement>(null)
  const [search, setSearch] = useDiscQuery()
  const matchesSearch = useDiscSearch(search, labels)
  const discDisplayState = useDisplayDisc()
  const deferredDiscDisplayState = useDeferredValue(discDisplayState)
  const allDiscs = useInventoryDiscs()
  const totalDiscsNum = allDiscs.length
  const { filterOption } = discDisplayState
  const { filterOption: deferredFilterOption } = deferredDiscDisplayState
  const compareDiscs = useDiscSort(deferredDiscDisplayState)
  // Sort first, so that changing a filter doesn't sort again.
  const sortedDiscs = useMemo(
    () => [...allDiscs].sort(compareDiscs),
    [allDiscs, compareDiscs]
  )
  const matchesFilters = useMemo(
    () => discFilter(deferredFilterOption),
    [deferredFilterOption]
  )
  const filtered = useMemo(
    () => sortedDiscs.filter(matchesFilters),
    [sortedDiscs, matchesFilters]
  )
  const results = useMemo(
    () => (matchesSearch ? filtered.filter(matchesSearch) : filtered),
    [filtered, matchesSearch]
  )

  const [showing, setShowing] = useState(false)
  if (showing && !selection?.ids.size) setShowing(false)
  const selected = selection?.ids
  const discs = useMemo(
    () =>
      showing && selected
        ? sortedDiscs.filter((disc) => selected.has(disc.id))
        : results,
    [showing, selected, sortedDiscs, results]
  )
  const hidden = useMemo(() => {
    if (!selected?.size || showing) return 0
    return (
      selected.size -
      results.reduce((n, disc) => n + Number(selected.has(disc.id)), 0)
    )
  }, [selected, showing, results])

  // A new order starts at the first disc. Added and changed discs move to
  // their place without scrolling the page.
  const { sortType, ascending } = discDisplayState
  const order = `${sortType} ${ascending} ${showing}`
  const previousOrder = useRef(order)
  useEffect(() => {
    if (previousOrder.current === order) return
    previousOrder.current = order
    if (window.scrollY) window.scrollTo(0, 0)
  }, [order])

  const discIds = useMemo(() => discs.map((disc) => disc.id), [discs])
  const filterOptionDispatch = useCallback(
    (option: Partial<DiscFilterOption>) =>
      database.displayDisc.set({
        filterOption: { ...filterOption, ...option },
      }),
    [database, filterOption]
  )
  function onReset() {
    database.displayDisc.set({ action: 'reset' })
    setSearch('')
  }
  function clearAll() {
    onReset()
    searchInput.current?.focus()
  }
  const filterInput = {
    allDiscs,
    filterOption: deferredFilterOption,
    matchesSearch,
    filteredIds: discIds,
  }
  const control = { filterOption, filterOptionDispatch }

  const removeFilter = useCallback(
    (option: Partial<DiscFilterOption>) => {
      filterOptionDispatch(option)
      // The button that did this goes away.
      searchInput.current?.focus()
    },
    [filterOptionDispatch]
  )
  const chips = useActiveDiscFilterChips(filterOption, removeFilter, phone)
  const { discSetKeys } = filterOption
  const count = (
    <CommandBarCount
      count={discIds.length}
      total={totalDiscsNum}
      label={t('inventory.discs', { count: totalDiscsNum })}
    />
  )
  const card = {
    locked,
    labels,
    onEdit,
    onMove: moveDisc,
    onSelect: selection?.onSelect,
  }
  const heading = {
    value: sortType,
    ascending,
    onChange: database.displayDisc.set.bind(database.displayDisc),
  }

  const slotHeading = (
    <ColumnHeading sort={{ ...heading, key: 'slot' }}>
      {t('slot')}
    </ColumnHeading>
  )
  return (
    <>
      {!!totalDiscsNum && (
        <CommandBar
          chips={
            <>
              {!showing && (
                <ActiveFilterChips
                  chips={chips}
                  onClearAll={discIds.length ? clearAll : undefined}
                />
              )}
              {selectionBar?.(hidden, showing, () => setShowing(!showing))}
            </>
          }
        >
          {!showing && (
            <>
              <div className="min-w-0 flex-1 md:min-w-52 md:max-w-60">
                <CommandBarSearch
                  inputRef={searchInput}
                  value={search}
                  onChange={setSearch}
                  label={t('gear.search')}
                  clear={{
                    label: t('gear.clearSearch'),
                    onClick: () => {
                      setSearch('')
                      searchInput.current?.focus()
                    },
                  }}
                />
              </div>
              {!phone && (
                <>
                  <div className="flex items-center gap-2">
                    <span aria-hidden className="text-muted-foreground text-sm">
                      {t('slot')}
                    </span>
                    <DiscSlotFilter {...control} />
                  </div>
                  <FilterPopover label={t('filterSet')}>
                    <FilterTotals {...filterInput}>
                      {({ setTotal }) => (
                        <DiscSetFilter
                          totals={setTotal}
                          discSetKeys={discSetKeys}
                          setDiscSetKeys={(discSetKeys) =>
                            filterOptionDispatch({ discSetKeys })
                          }
                        />
                      )}
                    </FilterTotals>
                  </FilterPopover>
                  <FilterPopover label={t('mainStat')} className="p-4">
                    <FilterTotals {...filterInput}>
                      {(totals) => (
                        <DiscMainStatFilter {...control} totals={totals} />
                      )}
                    </FilterTotals>
                  </FilterPopover>
                </>
              )}
              <FilterDrawerButton
                title={t('discFilter')}
                count={count}
                onReset={onReset}
              >
                {phone && search.trim() && (
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <strong className="min-w-0 wrap-anywhere">{search}</strong>
                    <Button
                      variant="outline"
                      className="pointer-coarse:h-11"
                      onClick={() => setSearch('')}
                    >
                      {t('gear.clearSearch')}
                    </Button>
                  </div>
                )}
                <Suspense fallback={<Skeleton className="h-96 w-full" />}>
                  <DiscFilterPanel
                    {...control}
                    allDiscs={allDiscs}
                    matchesSearch={matchesSearch}
                    filteredIds={discIds}
                    barFilters={!phone}
                  />
                </Suspense>
              </FilterDrawerButton>
            </>
          )}
          <div className="flex items-center flex-wrap justify-end gap-2 max-md:w-full md:ml-auto">
            <div
              className={cn(
                'mr-auto md:mr-1',
                // The tab above has the total.
                discIds.length === totalDiscsNum && 'sr-only'
              )}
            >
              {count}
            </div>
            <DiscSortButton table={view === 'table'} />
            <GearViewToggle />
          </div>
        </CommandBar>
      )}
      {moveNotice}
      {!discIds.length ? (
        totalDiscsNum ? (
          <EmptyState
            title={
              search.trim()
                ? t('inventory.noSearchMatches', {
                    query:
                      search.trim().length > 40
                        ? `${search.trim().slice(0, 40)}…`
                        : search.trim(),
                  })
                : t('inventory.noMatches')
            }
          >
            <Button
              variant="outline"
              size="lg"
              className="pointer-coarse:min-h-11"
              onClick={clearAll}
            >
              {t('resetFilters')}
            </Button>
          </EmptyState>
        ) : (
          <EmptyState title={t('inventory.empty')}>
            <span className="sr-only">{count}</span>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                size="lg"
                className="pointer-coarse:min-h-11"
                disabled={locked}
                onClick={onAdd}
              >
                {t('inventory.addOrScan')}
              </Button>
              <Button
                size="lg"
                className="pointer-coarse:min-h-11"
                variant="outline"
                asChild
              >
                <a href="#/settings">{t('inventory.import')}</a>
              </Button>
            </div>
          </EmptyState>
        )
      ) : (
        <Suspense fallback={<Skeleton className="h-[60vh] w-full bg-card" />}>
          {view === 'table' ? (
            <InventoryGrid
              key="table"
              tooltip={DiscRowTooltip}
              items={discs}
              cardHeight={GEAR_TABLE_ROW_PX}
              table={{
                label: t('gear.discs'),
                columns: discTableColumns,
                minWidth: 'min-w-[88rem] md:min-w-[85rem]',
                head: (
                  <>
                    {phone && slotHeading}
                    <ColumnHeading sort={{ ...heading, key: 'set' }}>
                      {t('filterSet')}
                    </ColumnHeading>
                    {!phone && slotHeading}
                    <ColumnHeading sort={{ ...heading, key: 'level' }}>
                      {t('editor.level')}
                    </ColumnHeading>
                    <ColumnHeading>{t('mainStat')}</ColumnHeading>
                    <ColumnHeading>{t('filterSubstats')}</ColumnHeading>
                    <ColumnHeading>{t('gear.owner')}</ColumnHeading>
                    <ColumnHeading>
                      <span className="sr-only">{t('gear.actions')}</span>
                    </ColumnHeading>
                  </>
                ),
              }}
              renderCard={(disc, imagePriority) => (
                <DiscTableRow
                  phone={phone}
                  {...card}
                  imagePriority={imagePriority}
                  disc={disc}
                  selected={!!selection?.ids.has(disc.id)}
                />
              )}
            />
          ) : (
            <InventoryGrid
              key="cards"
              tooltip={DiscRowTooltip}
              items={discs}
              cardHeight={DISC_ROW_CARD_HEIGHT_PX}
              renderCard={(disc, imagePriority) => (
                <DiscRowCard
                  {...card}
                  imagePriority={imagePriority}
                  disc={disc}
                  selected={!!selection?.ids.has(disc.id)}
                />
              )}
            />
          )}
        </Suspense>
      )}
    </>
  )
})

/** One removable chip per active disc filter. */
function useActiveDiscFilterChips(
  filterOption: DiscFilterOption,
  dispatch: (option: Partial<DiscFilterOption>) => void,
  phone: boolean
): ActiveFilterChip[] {
  const { t } = useTranslation(['disc', 'charNames_gen'])
  return useMemo(() => {
    const init = initialDiscFilterOption()
    const {
      slotKeys,
      discSetKeys,
      mainStatKeys,
      substats,
      rarity,
      levelLow,
      levelHigh,
      lines,
      locked,
      showEquipped,
      showInventory,
      locations,
    } = filterOption
    const chips: ActiveFilterChip[] = []
    // On wide screens the slot buttons are in the bar.
    if (phone && slotKeys.length !== init.slotKeys.length)
      chips.push({
        key: 'slots',
        label:
          slotKeys.length === 1
            ? t('slotName', { slotKey: slotKeys[0] })
            : t('inventory.slots', { slots: slotKeys.join(', ') }),
        onDelete: () => dispatch({ slotKeys: init.slotKeys }),
      })
    discSetKeys.forEach((setKey) =>
      chips.push({
        key: `set:${setKey}`,
        label: <DiscSetName setKey={setKey} />,
        onDelete: () =>
          dispatch({ discSetKeys: discSetKeys.filter((k) => k !== setKey) }),
      })
    )
    mainStatKeys.forEach((key) =>
      chips.push({
        key: `main:${key}`,
        label: (
          <StatLabel statKey={key}>
            {t('mainStat')}: {discStatName(key)}
          </StatLabel>
        ),
        onDelete: () =>
          dispatch({ mainStatKeys: mainStatKeys.filter((k) => k !== key) }),
      })
    )
    substats.forEach((key) =>
      chips.push({
        key: `sub:${key}`,
        label: (
          <StatLabel statKey={key}>
            {t('chips.sub', { value: discStatName(key) })}
          </StatLabel>
        ),
        onDelete: () =>
          dispatch({ substats: substats.filter((k) => k !== key) }),
      })
    )
    if (rarity.length !== allDiscRarityKeys.length)
      chips.push({
        key: 'rarity',
        label: t('chips.rarity', { value: rarity.join(', ') }),
        onDelete: () => dispatch({ rarity: init.rarity }),
      })
    if (levelLow !== init.levelLow || levelHigh !== init.levelHigh)
      chips.push({
        key: 'level',
        label: t('chips.level', { low: levelLow, high: levelHigh }),
        onDelete: () =>
          dispatch({ levelLow: init.levelLow, levelHigh: init.levelHigh }),
      })
    if (lines.length !== init.lines.length)
      chips.push({
        key: 'lines',
        label: t('chips.substatCount', { value: lines.join(', ') }),
        onDelete: () => dispatch({ lines: init.lines }),
      })
    if (locked.length === 1)
      chips.push({
        key: 'locked',
        label: t(
          locked[0] === 'locked' ? 'chips.lockedOnly' : 'chips.unlockedOnly'
        ),
        onDelete: () => dispatch({ locked: init.locked }),
      })
    if (!showInventory || !showEquipped) {
      const owners = locations
        .map((key) => t(`charNames_gen:${key}`))
        .join(', ')
      const label = showEquipped
        ? t('inventory.equipped')
        : locations.length
          ? t(showInventory ? 'inventory.withOwners' : 'inventory.owners', {
              owners,
            })
          : t(showInventory ? 'inventory.unequipped' : 'inventory.neither')
      chips.push({
        key: 'owners',
        label,
        onDelete: () =>
          dispatch({ showEquipped: true, showInventory: true, locations: [] }),
      })
    }
    return chips
  }, [filterOption, dispatch, t, phone])
}
