import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import { bulkCatTotal } from '@zenless-companion/common/util'
import {
  allLocationKeys,
  allWengineRarityKeys,
} from '@zenless-companion/zzz/consts'
import type { ICachedWengine, IDisplayWengine } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { getWengineStat } from '@zenless-companion/zzz/stats/wengine'
import { LocationFilterMultiAutocomplete } from '@zenless-companion/zzz/ui/character'
import {
  FilterField,
  FilterSwitch,
  FilterToggles,
} from '@zenless-companion/zzz/ui/inventory-grid'
import { LockIcon, LockOpenIcon } from 'lucide-react'
import { type ReactNode, Suspense, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

const lockedValues = ['locked', 'unlocked'] as const

export function ownerFilter(locations: IDisplayWengine['locations']) {
  return { locations, showEquipped: locations.length === 0 }
}

type FilterProps = {
  allWengines: readonly ICachedWengine[]
  wengines: readonly ICachedWengine[]
}

/** Per-category totals for the W-Engine filters, as "shown/total" counts. */
function useDrawerTotals({ allWengines, wengines }: FilterProps) {
  return useMemo(() => {
    const shown = new Set(wengines)
    const catKeys = {
      lockedTotal: ['locked', 'unlocked'],
      equippedTotal: ['equipped', 'unequipped'],
      locationTotal: allLocationKeys,
      wengineRarityTotals: allWengineRarityKeys,
    } as const
    return bulkCatTotal(catKeys, (ctMap) =>
      allWengines.forEach((wengine) => {
        const location = wengine.location
        const lock = wengine.lock ? 'locked' : 'unlocked'
        const equipped = location ? 'equipped' : 'unequipped'
        const rarity = getWengineStat(wengine.key).rarity
        ctMap['lockedTotal'][lock].total++
        ctMap['equippedTotal'][equipped].total++
        ctMap['locationTotal'][location].total++
        ctMap['wengineRarityTotals'][rarity].total++
        if (shown.has(wengine)) {
          ctMap['lockedTotal'][lock].current++
          ctMap['equippedTotal'][equipped].current++
          ctMap['locationTotal'][location].current++
          ctMap['wengineRarityTotals'][rarity].current++
        }
      })
    )
  }, [allWengines, wengines])
}

/** The W-Engine filters that live behind the "More filters" button. */
export default function WengineFilter({
  children,
  ...props
}: FilterProps & {
  /** Filters that have no place in the bar on a phone */
  children?: ReactNode
}) {
  const { t } = useTranslation(['page_wengine', 'ui', 'disc'])
  const { database } = useDatabaseContext()
  const state = useDataEntryBase(database.displayWengine)

  const { rarity, locked, showEquipped, showInventory, locations } = state
  const { lockedTotal, equippedTotal, locationTotal, wengineRarityTotals } =
    useDrawerTotals(props)

  return (
    <div className="flex flex-col gap-5">
      {children}
      <FilterField label={t('subheadings.rank')}>
        <FilterToggles
          label={t('subheadings.rank')}
          keys={allWengineRarityKeys}
          onChange={(rarity) => database.displayWengine.set({ rarity })}
          value={rarity}
          totals={wengineRarityTotals}
        >
          {(key) => key}
        </FilterToggles>
      </FilterField>
      <FilterField label={t('disc:gear.lock')}>
        <FilterToggles
          label={t('disc:gear.lock')}
          keys={lockedValues}
          value={locked}
          onChange={(locked) => database.displayWengine.set({ locked })}
          totals={lockedTotal}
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
          onChange={(showInventory) =>
            database.displayWengine.set({ showInventory })
          }
          total={equippedTotal['unequipped']}
        >
          {t('wengineInInv')}
        </FilterSwitch>
        <FilterSwitch
          checked={showEquipped}
          onChange={(showEquipped) =>
            database.displayWengine.set({ showEquipped, locations: [] })
          }
          total={equippedTotal['equipped']}
        >
          {t('equippedWengine')}
        </FilterSwitch>
        <p role="status" className="text-muted-foreground text-sm">
          {!showInventory && !showEquipped && !locations.length
            ? t('restoreScope')
            : t('chooseOwners')}
        </p>
        <Suspense fallback={null}>
          <LocationFilterMultiAutocomplete
            label={t('subheadings.agents')}
            totals={locationTotal}
            locations={showEquipped ? [] : locations}
            setLocations={(locations) =>
              database.displayWengine.set(ownerFilter(locations))
            }
          />
        </Suspense>
      </div>
    </div>
  )
}
