import { bulkCatTotal } from '@zenless-companion/common/util'
import type { DiscSlotKey } from '@zenless-companion/zzz/consts'
import {
  allDiscMainStatKeys,
  allDiscRarityKeys,
  allDiscSetKeys,
  allDiscSlotKeys,
  allDiscSubStatKeys,
  allLocationKeys,
  discSlotToMainStatKeys,
} from '@zenless-companion/zzz/consts'
import type { ICachedDisc } from '@zenless-companion/zzz/db'
import type { DiscFilterOption } from '@zenless-companion/zzz/util'
import { LockIcon, LockOpenIcon } from 'lucide-react'
import { memo, Suspense, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { LocationFilterMultiAutocomplete } from '../Character/LocationFilterMultiAutocomplete'
import {
  FilterField,
  FilterSwitch,
  FilterToggles,
} from '../Components/FilterToggles'
import { LevelRangeSlider } from '../Components/LevelRangeSlider'
import { DiscSetFilter, FilterPopover } from './DiscSetPicker'
import { discStatName } from './discStats'

const lockedValues = ['locked', 'unlocked'] as const
const lineValues = [1, 2, 3, 4] as const

interface DiscFilterPanelProps {
  filterOption: DiscFilterOption
  filterOptionDispatch: (option: Partial<DiscFilterOption>) => void
  filteredIds: string[]
  /** All discs are for one slot. */
  disableSlotFilter?: boolean
  /** Leaves out the slot, set and main stat, which are next to the panel. */
  barFilters?: boolean
}

/**
 * Per-category disc counts ("current" = among the filtered discs) used to label
 * every filter control.
 */
export function useDiscFilterTotals({
  allDiscs,
  filteredIds,
  slotKeys,
  disableSlotFilter = false,
}: {
  allDiscs: readonly ICachedDisc[]
  filteredIds: string[]
  slotKeys: DiscSlotKey[]
  disableSlotFilter?: boolean
}) {
  const swapSlot = disableSlotFilter ? slotKeys[0] : undefined
  const filtered = useMemo(() => new Set(filteredIds), [filteredIds])
  return useMemo(() => {
    const catKeys = {
      rarityTotal: allDiscRarityKeys,
      slotTotal: allDiscSlotKeys,
      lockedTotal: ['locked', 'unlocked'],
      linesTotal: [0, 1, 2, 3, 4],
      equippedTotal: ['equipped', 'unequipped'],
      setTotal: allDiscSetKeys,
      mainStatTotal: allDiscMainStatKeys,
      subStatTotal: allDiscSubStatKeys,
      locationTotal: allLocationKeys,
    } as const
    return bulkCatTotal(catKeys, (ctMap) =>
      allDiscs.forEach((disc) => {
        // A swap counts only discs that fit the fixed slot.
        if (disableSlotFilter && disc.slotKey !== swapSlot) return
        const { id, rarity, slotKey, location, setKey, mainStatKey, substats } =
          disc
        const lock = disc.lock ? 'locked' : 'unlocked'
        const lns = disc.substats.length
        const equipped = location ? 'equipped' : 'unequipped'
        const current = filtered.has(id)
        ctMap['rarityTotal'][rarity].total++
        ctMap['slotTotal'][slotKey].total++
        ctMap['lockedTotal'][lock].total++
        ctMap['linesTotal'][lns] && ctMap['linesTotal'][lns].total++
        ctMap['equippedTotal'][equipped].total++
        ctMap['setTotal'][setKey].total++
        ctMap['mainStatTotal'][mainStatKey].total++
        substats.forEach((sub) => {
          const subKey = sub.key
          if (!subKey) return
          ctMap['subStatTotal'][subKey].total++
          if (current) ctMap['subStatTotal'][subKey].current++
        })
        if (location) ctMap['locationTotal'][location].total++

        if (current) {
          ctMap['rarityTotal'][rarity].current++
          ctMap['slotTotal'][slotKey].current++
          ctMap['lockedTotal'][lock].current++
          ctMap['linesTotal'][lns].current++
          ctMap['equippedTotal'][equipped].current++
          ctMap['setTotal'][setKey].current++
          ctMap['mainStatTotal'][mainStatKey].current++
          if (location) ctMap['locationTotal'][location].current++
        }
      })
    )
  }, [allDiscs, disableSlotFilter, swapSlot, filtered])
}

export function DiscFilterPanel({
  allDiscs,
  filteredIds,
  ...props
}: DiscFilterPanelProps & { allDiscs: readonly ICachedDisc[] }) {
  const totals = useDiscFilterTotals({
    allDiscs,
    filteredIds,
    slotKeys: props.filterOption.slotKeys,
    disableSlotFilter: props.disableSlotFilter,
  })
  return <DiscFilterControls {...props} totals={totals} />
}

type Totals = ReturnType<typeof useDiscFilterTotals>
type FilterControlProps = Pick<
  DiscFilterPanelProps,
  'filterOption' | 'filterOptionDispatch'
> & { totals?: Totals }

export function DiscSlotFilter({
  filterOption,
  filterOptionDispatch,
  totals,
}: FilterControlProps) {
  const { t } = useTranslation('disc')
  return (
    <FilterToggles
      label={t('slot')}
      keys={allDiscSlotKeys}
      value={filterOption.slotKeys}
      onChange={(slotKeys) => filterOptionDispatch({ slotKeys })}
      totals={totals?.['slotTotal']}
      itemLabel={totals ? undefined : (slotKey) => t('slotName', { slotKey })}
    >
      {(slotKey) => slotKey}
    </FilterToggles>
  )
}

export function DiscMainStatFilter({
  filterOption,
  filterOptionDispatch,
  totals,
}: FilterControlProps) {
  const { t } = useTranslation('disc')
  const { slotKeys, mainStatKeys } = filterOption
  const possible = new Set([
    ...slotKeys.flatMap((slotKey) => discSlotToMainStatKeys[slotKey]),
    ...mainStatKeys,
  ])
  return (
    <FilterToggles
      offWhenEmpty
      label={t('autocompleteLabels.mainStats')}
      keys={allDiscMainStatKeys.filter((key) => possible.has(key))}
      value={mainStatKeys}
      onChange={(mainStatKeys) => filterOptionDispatch({ mainStatKeys })}
      totals={totals?.['mainStatTotal']}
    >
      {discStatName}
    </FilterToggles>
  )
}

export const DiscFilterControls = memo(function DiscFilterControls({
  filterOption,
  filterOptionDispatch,
  disableSlotFilter = false,
  barFilters = false,
  totals,
}: Omit<DiscFilterPanelProps, 'filteredIds'> & { totals: Totals }) {
  const { t } = useTranslation(['disc', 'ui'])
  const {
    discSetKeys,
    rarity,
    levelLow,
    levelHigh,
    substats,
    locations,
    showEquipped,
    showInventory,
    locked,
    lines,
  } = filterOption
  const { equippedTotal } = totals
  const control = { filterOption, filterOptionDispatch, totals }
  return (
    <div className="flex flex-col gap-5">
      {!barFilters && (
        <>
          {!disableSlotFilter && (
            <FilterField label={t('slot')}>
              <DiscSlotFilter {...control} />
            </FilterField>
          )}
          <FilterPopover
            label={t('autocompleteLabels.sets')}
            activeCount={discSetKeys.length}
          >
            <DiscSetFilter
              totals={totals['setTotal']}
              discSetKeys={discSetKeys}
              setDiscSetKeys={(discSetKeys) =>
                filterOptionDispatch({ discSetKeys })
              }
            />
          </FilterPopover>
          <FilterField label={t('mainStat')}>
            <DiscMainStatFilter {...control} />
          </FilterField>
        </>
      )}
      <FilterField label={t('filterSubstats')}>
        <FilterToggles
          offWhenEmpty
          label={t('autocompleteLabels.substats')}
          keys={allDiscSubStatKeys}
          value={substats}
          onChange={(substats) => filterOptionDispatch({ substats })}
          totals={totals['subStatTotal']}
        >
          {discStatName}
        </FilterToggles>
      </FilterField>
      <FilterField label={t('inventory.level')}>
        <LevelRangeSlider
          gear="disc"
          low={levelLow}
          high={levelHigh}
          onChange={(levelLow, levelHigh) =>
            filterOptionDispatch({ levelLow, levelHigh })
          }
        />
      </FilterField>
      <FilterField label={t('rank')}>
        <FilterToggles
          label={t('rank')}
          keys={allDiscRarityKeys}
          value={rarity}
          onChange={(rarity) => filterOptionDispatch({ rarity })}
          totals={totals['rarityTotal']}
        >
          {(key) => key}
        </FilterToggles>
      </FilterField>
      <FilterField label={t('gear.lines')}>
        <FilterToggles
          label={t('gear.lines')}
          keys={lineValues}
          value={lines}
          onChange={(lines) => filterOptionDispatch({ lines })}
          totals={totals['linesTotal']}
        >
          {(key) => key}
        </FilterToggles>
      </FilterField>
      <FilterField label={t('gear.lock')}>
        <FilterToggles
          label={t('gear.lock')}
          keys={lockedValues}
          value={locked}
          onChange={(locked) => filterOptionDispatch({ locked })}
          totals={totals['lockedTotal']}
        >
          {(key) => (
            <>
              {key === 'locked' ? <LockIcon /> : <LockOpenIcon />}
              {t(`ui:${key}`)}
            </>
          )}
        </FilterToggles>
      </FilterField>
      <div className="flex flex-col gap-2 border-t pt-4">
        <FilterSwitch
          checked={showInventory}
          onChange={(showInventory) => filterOptionDispatch({ showInventory })}
          total={equippedTotal['unequipped']}
        >
          {t('unequippedDiscs')}
        </FilterSwitch>
        <FilterSwitch
          checked={showEquipped}
          onChange={(showEquipped) =>
            filterOptionDispatch({ showEquipped, locations: [] })
          }
          total={equippedTotal['equipped']}
        >
          {t('equippedDiscs')}
        </FilterSwitch>
        <Suspense fallback={null}>
          <LocationFilterMultiAutocomplete
            totals={totals['locationTotal']}
            locations={showEquipped ? [] : locations}
            setLocations={(locations) =>
              filterOptionDispatch({
                locations,
                showEquipped: locations.length === 0,
              })
            }
          />
          <p className="text-muted-foreground text-sm">
            {t('inventory.chooseOwners')}
          </p>
        </Suspense>
      </div>
    </div>
  )
})
