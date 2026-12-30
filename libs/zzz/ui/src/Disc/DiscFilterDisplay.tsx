import { objKeyMap } from '@zenless-companion/common/util'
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
import {
  type DiscFilterOption,
  discFilter,
  initialDiscFilterOption,
} from '@zenless-companion/zzz/util'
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
import { DiscStat } from './DiscStat'

const lockedValues = ['locked', 'unlocked'] as const
const lineValues = [1, 2, 3, 4] as const

interface DiscFilterPanelProps {
  allDiscs: readonly ICachedDisc[]
  filterOption: DiscFilterOption
  filterOptionDispatch: (option: Partial<DiscFilterOption>) => void
  filteredIds: string[]
  matchesSearch?: (disc: ICachedDisc) => boolean
  /** All discs are for one slot. */
  disableSlotFilter?: boolean
  /** Leaves out the slot, set and main stat, which are next to the panel. */
  barFilters?: boolean
}

/** Inventory choices include discs excluded only by their own group.
 * Swap dialogs supply their own fixed candidate list instead. */
export function useDiscFilterTotals({
  allDiscs,
  filteredIds,
  filterOption,
  matchesSearch,
}: Pick<DiscFilterPanelProps, 'allDiscs' | 'filteredIds' | 'matchesSearch'> & {
  filterOption?: DiscFilterOption
}) {
  return useMemo(() => {
    const totals = {
      rarityTotal: objKeyMap(allDiscRarityKeys, () => 0),
      slotTotal: objKeyMap(allDiscSlotKeys, () => 0),
      lockedTotal: { locked: 0, unlocked: 0 },
      linesTotal: objKeyMap(lineValues, () => 0),
      equippedTotal: { equipped: 0, unequipped: 0 },
      setTotal: objKeyMap(allDiscSetKeys, () => 0),
      mainStatTotal: objKeyMap(allDiscMainStatKeys, () => 0),
      subStatTotal: objKeyMap(allDiscSubStatKeys, () => 0),
      locationTotal: objKeyMap(allLocationKeys, () => 0),
    }
    const shown = new Set(filteredIds)
    const defaults = initialDiscFilterOption()
    const without = (reset: Partial<DiscFilterOption>) =>
      filterOption && discFilter({ ...filterOption, ...reset })
    const slot = without({ slotKeys: defaults.slotKeys })
    const set = without({ discSetKeys: [] })
    const main = without({ mainStatKeys: [] })
    const rank = without({ rarity: defaults.rarity })
    const lock = without({ locked: defaults.locked })
    const owner = without({
      showEquipped: true,
      showInventory: true,
      locations: [],
    })
    const lines = without({ lines: defaults.lines })
    for (const disc of allDiscs) {
      const visible = shown.has(disc.id)
      if (
        !visible &&
        (!filterOption || (matchesSearch && !matchesSearch(disc)))
      )
        continue
      const { location, substats } = disc
      if (visible || rank?.(disc)) totals.rarityTotal[disc.rarity]++
      if (visible || slot?.(disc)) totals.slotTotal[disc.slotKey]++
      if (visible || lock?.(disc))
        totals.lockedTotal[disc.lock ? 'locked' : 'unlocked']++
      if (visible || owner?.(disc)) {
        totals.equippedTotal[location ? 'equipped' : 'unequipped']++
        totals.locationTotal[location]++
      }
      if (visible || set?.(disc)) totals.setTotal[disc.setKey]++
      if (visible || main?.(disc)) totals.mainStatTotal[disc.mainStatKey]++
      const line = lineValues.find((value) => value === substats.length)
      if (line && (visible || lines?.(disc))) totals.linesTotal[line]++
      // Substats are required together. Adding one can only narrow the results.
      if (visible)
        for (const { key } of substats) if (key) totals.subStatTotal[key]++
    }
    return totals
  }, [allDiscs, filteredIds, filterOption, matchesSearch])
}

export function DiscFilterPanel({
  allDiscs,
  filteredIds,
  matchesSearch,
  ...props
}: DiscFilterPanelProps) {
  const totals = useDiscFilterTotals({
    allDiscs,
    filteredIds,
    matchesSearch,
    filterOption: props.disableSlotFilter ? undefined : props.filterOption,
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
      itemLabel={(slotKey) =>
        totals
          ? t('inventory.slotCount', {
              slot: slotKey,
              count: totals.slotTotal[slotKey],
            })
          : t('slotName', { slotKey })
      }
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
      {(key) => <DiscStat statKey={key} />}
    </FilterToggles>
  )
}

export const DiscFilterControls = memo(function DiscFilterControls({
  filterOption,
  filterOptionDispatch,
  disableSlotFilter = false,
  barFilters = false,
  totals,
}: Omit<DiscFilterPanelProps, 'filteredIds' | 'allDiscs' | 'matchesSearch'> & {
  totals: Totals
}) {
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
  // Every disc in slots 1 to 3 has the same main stat.
  const hasMainStatChoice =
    !disableSlotFilter ||
    discSlotToMainStatKeys[filterOption.slotKeys[0]].length > 1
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
          {hasMainStatChoice && (
            <FilterField label={t('mainStat')}>
              <DiscMainStatFilter {...control} />
            </FilterField>
          )}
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
          {(key) => <DiscStat statKey={key} />}
        </FilterToggles>
      </FilterField>
      <FilterField label={t('editor.level')}>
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
          itemLabel={(lines) =>
            t('inventory.lineCount', {
              lines: t('inventory.lines', { count: lines }),
              count: totals.linesTotal[lines],
            })
          }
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
        </Suspense>
      </div>
    </div>
  )
})
