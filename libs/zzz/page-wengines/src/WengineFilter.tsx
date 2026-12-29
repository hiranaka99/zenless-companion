import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import { objKeyMap } from '@zenless-companion/common/util'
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

/** How many of the shown W-Engines each filter value has. */
function useDrawerTotals(wengines: readonly ICachedWengine[]) {
  return useMemo(() => {
    const totals = {
      lockedTotal: { locked: 0, unlocked: 0 },
      equippedTotal: { equipped: 0, unequipped: 0 },
      locationTotal: objKeyMap(allLocationKeys, () => 0),
      wengineRarityTotals: objKeyMap(allWengineRarityKeys, () => 0),
    }
    for (const { key, location, lock } of wengines) {
      totals.lockedTotal[lock ? 'locked' : 'unlocked']++
      totals.equippedTotal[location ? 'equipped' : 'unequipped']++
      totals.locationTotal[location]++
      totals.wengineRarityTotals[getWengineStat(key).rarity]++
    }
    return totals
  }, [wengines])
}

/** The W-Engine filters that live behind the "More filters" button. */
export default function WengineFilter({
  wengines,
  children,
}: {
  wengines: readonly ICachedWengine[]
  /** Filters that have no place in the bar on a phone */
  children?: ReactNode
}) {
  const { t } = useTranslation(['page_wengine', 'ui', 'disc'])
  const { database } = useDatabaseContext()
  const state = useDataEntryBase(database.displayWengine)

  const { rarity, locked, showEquipped, showInventory, locations } = state
  const { lockedTotal, equippedTotal, locationTotal, wengineRarityTotals } =
    useDrawerTotals(wengines)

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
          {!showInventory &&
            !showEquipped &&
            !locations.length &&
            t('restoreScope')}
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
