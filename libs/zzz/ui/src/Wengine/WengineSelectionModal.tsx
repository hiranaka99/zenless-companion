import { usePrev } from '@zenless-companion/common/ui'
import { catTotal, objKeyMap } from '@zenless-companion/common/util'
import { wengineThumbnail } from '@zenless-companion/zzz/assets/wengines'
import type {
  SpecialtyKey,
  WengineKey,
  WengineRarityKey,
} from '@zenless-companion/zzz/consts'
import {
  allSpecialtyKeys,
  allWengineKeys,
  allWengineRarityKeys,
  isWengineKey,
} from '@zenless-companion/zzz/consts'
import { Button } from '@zenless-companion/zzz/kit/button'
import { getWengineStat } from '@zenless-companion/zzz/stats/wengine'
import { cn } from 'cn'
import {
  memo,
  useCallback,
  useDeferredValue,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { CommandBarSearch } from '../Components/CommandBar'
import { FilterToggles } from '../Components/FilterToggles'
import { rankText } from '../Components/GearCard'
import { GearDialog } from '../Components/GearDialog'
import { GameTooltip, WengineTooltipContent } from '../GameTooltip'
import { SpecialtyFilter } from './SpecialtyFilter'
import { SpecialtyIcon } from './WengineFace'
import { useWengineNames } from './WengineTrans'
import { normalizedWengineNames, normalizeWengineName } from './wengineSortUtil'

const rarityRank = objKeyMap(allWengineRarityKeys, (_, index) => index)

type WengineSelectionModalProps = {
  show: boolean
  onHide: () => void
  onSelect: (wKey: WengineKey) => void
  wengineTypeFilter?: SpecialtyKey | ''
  /** Phase whose effect the tooltips show, e.g. the engine being swapped */
  phase?: number
}

function useSelectionFilters(
  wengineTypeFilter: WengineSelectionModalProps['wengineTypeFilter']
) {
  const [wengineFilter, setWenginefilter] = useState<SpecialtyKey[]>(
    wengineTypeFilter ? [wengineTypeFilter] : [...allSpecialtyKeys]
  )
  if (usePrev(wengineTypeFilter) !== wengineTypeFilter && wengineTypeFilter)
    setWenginefilter([wengineTypeFilter])

  const [searchTerm, setSearchTerm] = useState('')
  const [rarity, setRarity] = useState<WengineRarityKey[]>([
    ...allWengineRarityKeys,
  ])
  return {
    wengineFilter,
    setWenginefilter,
    searchTerm,
    setSearchTerm,
    rarity,
    setRarity,
  }
}

export function WengineSelectionModal(props: WengineSelectionModalProps) {
  const filters = useSelectionFilters(props.wengineTypeFilter)
  return props.show ? (
    <WengineSelectionModalBody {...props} {...filters} />
  ) : null
}

function WengineSelectionModalBody({
  onHide,
  onSelect,
  phase = 1,
  wengineFilter,
  setWenginefilter,
  searchTerm,
  setSearchTerm,
  rarity,
  setRarity,
}: WengineSelectionModalProps & ReturnType<typeof useSelectionFilters>) {
  const { t } = useTranslation(['page_wengine', 'ui'])
  const searchInput = useRef<HTMLInputElement>(null)
  const clearSearch = useCallback(() => {
    setSearchTerm('')
    searchInput.current?.focus()
  }, [setSearchTerm])
  const clearFilters = useCallback(() => {
    clearSearch()
    setWenginefilter([...allSpecialtyKeys])
    setRarity([...allWengineRarityKeys])
  }, [clearSearch, setWenginefilter, setRarity])
  const names = useWengineNames()

  const query = normalizeWengineName(useDeferredValue(searchTerm))
  const searchNames = useMemo(() => normalizedWengineNames(names), [names])

  const wengineIdList = useMemo(
    () =>
      allWengineKeys
        .filter((wKey) => wengineFilter.includes(getWengineStat(wKey).type))
        .filter((wKey) => searchNames[wKey].includes(query))
        .filter((wKey) => rarity.includes(getWengineStat(wKey).rarity))
        .sort(
          (a, b) =>
            rarityRank[getWengineStat(a).rarity] -
            rarityRank[getWengineStat(b).rarity]
        ),
    [query, rarity, searchNames, wengineFilter]
  )

  const visible = useMemo(() => new Set(wengineIdList), [wengineIdList])
  const wengineTotals = useMemo(() => {
    const totals = objKeyMap(allSpecialtyKeys, () => ({
      current: 0,
      total: 0,
    }))
    for (const key of allWengineKeys) {
      const count = totals[getWengineStat(key).type]
      count.total++
      if (visible.has(key)) count.current++
    }
    return totals
  }, [visible])

  const wengineRarityTotals = useMemo(
    () =>
      catTotal(allWengineRarityKeys, (ct) =>
        allWengineKeys.forEach((wk) => {
          const wr = getWengineStat(wk).rarity
          ct[wr].total++
          if (visible.has(wk)) ct[wr].current++
        })
      ),
    [visible]
  )

  return (
    <GearDialog
      title={t('selectWengine')}
      onClose={onHide}
      initialFocus={searchInput}
      className="sm:max-w-[min(72rem,calc(100%-4rem))]"
      bodyClassName="flex flex-col p-0 sm:p-0 overflow-hidden"
      toolbar={
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-full sm:w-64">
            <CommandBarSearch
              inputRef={searchInput}
              value={searchTerm}
              onChange={setSearchTerm}
              label={t('wengineName')}
              clear={{
                label: t('inventory.clearSearch'),
                onClick: clearSearch,
              }}
            />
          </div>
          <SpecialtyFilter
            value={wengineFilter}
            totals={wengineTotals}
            onChange={setWenginefilter}
          />
          <FilterToggles
            label={t('subheadings.rank')}
            keys={allWengineRarityKeys}
            onChange={setRarity}
            value={rarity}
            totals={wengineRarityTotals}
          >
            {(key) => key}
          </FilterToggles>
        </div>
      }
    >
      {wengineFilter.length !== allSpecialtyKeys.length && (
        <p className="px-4 pt-3 text-muted-foreground text-sm sm:px-6">
          {t('specialty.count', {
            name: wengineFilter.map((key) => t(`specialty.${key}`)).join(', '),
            current: wengineIdList.length,
            total: wengineFilter.reduce(
              (sum, key) => sum + wengineTotals[key].total,
              0
            ),
          })}
        </p>
      )}
      <WengineResults
        matches={wengineIdList}
        names={names}
        phase={phase}
        onHide={onHide}
        onSelect={onSelect}
        clearFilters={clearFilters}
      />
    </GearDialog>
  )
}

const WengineResults = memo(function WengineResults({
  matches,
  names,
  phase,
  onHide,
  onSelect,
  clearFilters,
}: Pick<WengineSelectionModalProps, 'onHide' | 'onSelect'> & {
  matches: WengineKey[]
  names: ReturnType<typeof useWengineNames>
  phase: number
  clearFilters: () => void
}) {
  const { t } = useTranslation(['page_wengine', 'ui'])
  const catalogId = useId()
  return (
    <GameTooltip
      sx={{ display: 'contents' }}
      targetSelector="button[data-wengine]"
      title={(button) => {
        const key = button.dataset['wengine']
        return (
          isWengineKey(key) && (
            <WengineTooltipContent wengineKey={key} phase={phase} />
          )
        )
      }}
    >
      <ul
        style={{ overflowY: 'auto' }}
        className="grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(min(16rem,100%),1fr))] gap-2 overscroll-contain p-4 sm:px-6"
      >
        {!matches.length && (
          <li className="col-span-full flex flex-col items-center gap-3 py-12 text-center">
            <p role="status">{t('noCatalogMatches')}</p>
            <Button
              variant="outline"
              onClick={clearFilters}
              className="pointer-coarse:h-11"
            >
              {t('ui:clearAll')}
            </Button>
          </li>
        )}
        {matches.map((key) => {
          const { rarity, type } = getWengineStat(key)
          const descriptionId = `${catalogId}-${key}`
          return (
            <li key={key}>
              <button
                type="button"
                data-wengine={key}
                aria-describedby={descriptionId}
                onClick={() => {
                  onHide()
                  onSelect(key)
                }}
                className="flex h-full w-full items-center gap-3 rounded-lg bg-card p-2 text-left outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                <img
                  loading="lazy"
                  decoding="async"
                  src={wengineThumbnail(key)}
                  alt=""
                  width={64}
                  height={64}
                  className={`grad-${rarity} shrink-0 rounded-md`}
                />
                <span className="min-w-0 flex-1">
                  <span hidden id={descriptionId}>
                    {t('catalogDescription', {
                      rank: rarity,
                      specialty: t(`specialty.${type}`),
                    })}
                  </span>
                  <span className="block font-medium text-heading leading-5 [overflow-wrap:anywhere]">
                    {names[key]}
                  </span>
                  <span aria-hidden className="mt-1 flex items-center gap-2">
                    <span className={cn('font-semibold', rankText[rarity])}>
                      {rarity}
                    </span>
                    <SpecialtyIcon specialty={type} name="" />
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </GameTooltip>
  )
})
