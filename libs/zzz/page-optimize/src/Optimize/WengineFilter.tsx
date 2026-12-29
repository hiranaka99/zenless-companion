import { useDataManagerValues } from '@zenless-companion/common/database-ui'
import { useStableValue } from '@zenless-companion/common/react-util'
import { handleMultiSelect, objKeyMap } from '@zenless-companion/common/util'
import { specialtyDefIcon } from '@zenless-companion/zzz/assets/common'
import {
  allSpecialtyKeys,
  allWengineKeys,
  type CharacterKey,
  type WengineKey,
} from '@zenless-companion/zzz/consts'
import { type ICachedWengine, initialWengine } from '@zenless-companion/zzz/db'
import {
  OptConfigContext,
  useCharacterContext,
  useDatabaseContext,
  useTargetSetting,
  useTeam,
} from '@zenless-companion/zzz/db-ui'
import {
  CharCalcMockCountProvider,
  useSetupOwner,
  WengineSheetDisplay,
} from '@zenless-companion/zzz/formula-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { countWenginesBySpecialty } from '@zenless-companion/zzz/solver'
import { getWengineStat } from '@zenless-companion/zzz/stats/wengine'
import { memo, Suspense, useContext, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ChangesSetupOf,
  FilterSwitch,
  FilterToggle,
  RestoreDefaults,
} from './FilterControls'
import { LevelFilter } from './LevelFilter'

const toggleSpecialty = handleMultiSelect([...allSpecialtyKeys])

/** Whether to search W-Engines, which ones, and which of their effects count. */
export function WengineFilter({
  wengines,
  keepsGear,
}: {
  wengines: ICachedWengine[]
  keepsGear: readonly CharacterKey[]
}) {
  const { t } = useTranslation(['page_optimize', 'page_wengine'])
  const { database } = useDatabaseContext()
  const { optConfigId, optConfig } = useContext(OptConfigContext)
  return (
    <div className="flex flex-col gap-6">
      <FilterSwitch
        label={t('optimizeWengine')}
        help={optConfig.optWengine ? undefined : t('equippedWengineOnly')}
        checked={optConfig.optWengine}
        onChange={(optWengine) =>
          database.optConfigs.set(optConfigId, { optWengine })
        }
      />
      {optConfig.optWengine && (
        <>
          <div className="flex flex-col gap-2">
            <h3 className="font-semibold">{t('page_wengine:levelRange')}</h3>
            <LevelFilter gear="wengine" />
          </div>
          <Specialties keepsGear={keepsGear} />
          <RestoreDefaults
            fields={['wlevelLow', 'wlevelHigh', 'wEngineTypes']}
          />
          <Suspense fallback={<Skeleton className="h-125 w-full" />}>
            <WengineConditionals wengines={wengines} />
          </Suspense>
        </>
      )}
    </div>
  )
}

function Specialties({ keepsGear }: { keepsGear: readonly CharacterKey[] }) {
  const { t } = useTranslation(['page_optimize', 'page_wengine'])
  const { database } = useDatabaseContext()
  const { optConfigId, optConfig } = useContext(OptConfigContext)
  const { wEngineTypes, wlevelLow, wlevelHigh, useEquippedWengine } = optConfig
  const wengines = useDataManagerValues(database.wengines)
  const { key: characterKey } = useCharacterContext()!
  const totals = useMemo(
    () =>
      countWenginesBySpecialty(
        characterKey,
        keepsGear,
        { wlevelLow, wlevelHigh, useEquippedWengine },
        wengines
      ),
    [
      characterKey,
      keepsGear,
      wengines,
      wlevelLow,
      wlevelHigh,
      useEquippedWengine,
    ]
  )
  const title = t('page_wengine:specialty.label')
  return (
    <fieldset aria-label={title} className="min-w-0 flex flex-col gap-2">
      <h3 className="font-semibold">{title}</h3>
      <div className="flex flex-wrap gap-2">
        {allSpecialtyKeys.map((key) => {
          const name = t(`page_wengine:specialty.${key}`)
          const count = totals[key]
          return (
            <FilterToggle
              key={key}
              pressed={wEngineTypes.includes(key)}
              aria-label={t('page_wengine:specialty.count', {
                name,
                current: count,
                total: count,
              })}
              onPressedChange={() =>
                database.optConfigs.set(optConfigId, {
                  wEngineTypes: toggleSpecialty(wEngineTypes, key),
                })
              }
            >
              <img src={specialtyDefIcon(key)} alt="" className="size-5" />
              {name}
              <span className="text-muted-foreground">{count}</span>
            </FilterToggle>
          )
        })}
      </div>
    </fieldset>
  )
}

function WengineConditionals({ wengines }: { wengines: ICachedWengine[] }) {
  const { t } = useTranslation('page_optimize')
  const character = useCharacterContext()!
  const owner = useSetupOwner()!
  const team = useTeam(owner)
  const conditionals = useTargetSetting(owner, 'conditionals')
  const { database } = useDatabaseContext()
  const owned = useDataManagerValues(database.wengines)
  const [showAll, setShowAll] = useState(false)
  const { optConfig } = useContext(OptConfigContext)
  const wEngineTypes = useStableValue(optConfig.wEngineTypes)
  const counts = useMemo(() => {
    const counts = objKeyMap(allWengineKeys, () => 0)
    for (const { key } of wengines) counts[key]++
    return counts
  }, [wengines])
  // Counts reflect eligibility, but keep owned sheets editable even at zero.
  const wengineKeys = useStableValue(
    useMemo(() => {
      const relevant = new Set<string>(owned.map(({ key }) => key))
      for (const { sheet } of conditionals) relevant.add(sheet)
      return allWengineKeys.filter(
        (key) =>
          (showAll || relevant.has(key)) &&
          (!wEngineTypes.length ||
            wEngineTypes.includes(getWengineStat(key).type))
      )
    }, [owned, conditionals, wEngineTypes, showAll])
  )
  return (
    <div className="flex flex-col gap-3 border-t pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{t('wengineCond')}</h3>
        <Button
          variant="outline"
          className="h-11 md:h-9"
          onClick={() => setShowAll(!showAll)}
        >
          {t(showAll ? 'showRelevantWengines' : 'showAllWengines')}
        </Button>
      </div>
      <p className="max-w-[75ch] text-muted-foreground">
        {t('wenginePreview')}
      </p>
      <ChangesSetupOf />
      {team && (
        <CharCalcMockCountProvider
          character={character}
          team={team}
          wengineKeys={wengineKeys}
        >
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-3">
            {wengineKeys.map((key) => (
              <WengineSheet key={key} wengineKey={key} count={counts[key]} />
            ))}
          </div>
        </CharCalcMockCountProvider>
      )}
    </div>
  )
}

const WengineSheet = memo(function WengineSheet({
  wengineKey,
  count,
}: {
  wengineKey: WengineKey
  count: number
}) {
  const wengine = useMemo(() => initialWengine(wengineKey), [wengineKey])
  return (
    <WengineSheetDisplay
      wengine={wengine}
      headerAction={<span className="px-2 font-semibold">{count}</span>}
      fade={!count}
    />
  )
})
