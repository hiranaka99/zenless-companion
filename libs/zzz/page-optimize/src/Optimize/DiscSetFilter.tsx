import { toggleArr } from '@zenless-companion/common/util'
import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import type { DiscSetKey, DiscSlotKey } from '@zenless-companion/zzz/consts'
import { allDiscSetKeys, allDiscSlotKeys } from '@zenless-companion/zzz/consts'
import {
  OptConfigContext,
  useDatabaseContext,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Input } from '@zenless-companion/zzz/kit/input'
import { Label } from '@zenless-companion/zzz/kit/label'
import { cn } from 'cn'
import { memo, useCallback, useContext, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FilterSwitch, FilterToggle, RestoreDefaults } from './FilterControls'
import {
  RecommendedIcon,
  RecommendedNote,
  useRecommendedDiscs,
} from './RecommendedDiscs'

const rules = [
  { key: 'setFilter2', pieces: 2 },
  { key: 'setFilter4', pieces: 4 },
] as const
type SetRule = (typeof rules)[number]['key']
type ToggleSet = (rule: SetRule, key: DiscSetKey) => void

/** Which sets a build can have, and how its discs can be split over them. */
export function DiscSetFilter({
  counts,
}: {
  counts: Record<DiscSetKey, Record<DiscSlotKey, number>>
}) {
  const { t } = useTranslation(['page_optimize', 'discNames_gen'])
  const { database } = useDatabaseContext()
  const { optConfigId, optConfig } = useContext(OptConfigContext)
  const { setFilter2, setFilter4 } = optConfig
  const recommended = useRecommendedDiscs().sets
  const summaries = {
    setFilter2: useRef<HTMLParagraphElement>(null),
    setFilter4: useRef<HTMLParagraphElement>(null),
  }
  const toggle = useCallback<ToggleSet>(
    (rule, key) => {
      database.optConfigs.set(optConfigId, (config) => ({
        [rule]: toggleArr(config[rule], key),
      }))
    },
    [database, optConfigId]
  )
  const [showAllSets, setShowAllSets] = useState(false)
  const [search, setSearch] = useState('')
  const searchId = useId()
  const query = search.trim().toLowerCase()
  // A search covers every set, also those without eligible discs.
  const visibleSetKeys = allDiscSetKeys.filter((key) =>
    query
      ? t(`discNames_gen:${key}`).toLowerCase().includes(query)
      : showAllSets ||
        recommended.includes(key) ||
        setFilter2.includes(key) ||
        setFilter4.includes(key) ||
        Object.values(counts[key]).some((count) => count > 0)
  )
  return (
    <div className="flex flex-col gap-4">
      <RecommendedNote />
      {/* A rule without sets only shows to screen readers, which hear of a reset. */}
      <div
        className={cn(!setFilter2.length && !setFilter4.length && 'sr-only')}
      >
        {rules.map(({ key, pieces }) => (
          <div
            key={key}
            className={
              optConfig[key].length
                ? 'flex items-center gap-3 border-b py-1'
                : 'sr-only'
            }
          >
            <p
              ref={summaries[key]}
              role="status"
              tabIndex={-1}
              className="min-w-0 flex-1 font-semibold outline-none [overflow-wrap:anywhere]"
            >
              {t('discSetRule', {
                pieces,
                sets: optConfig[key].length
                  ? optConfig[key].map((set) => t(`discNames_gen:${set}`))
                  : [t('anySet')],
              })}
            </p>
            {!!optConfig[key].length && (
              <Button
                variant="ghost"
                className="h-11 md:h-9"
                onClick={() => {
                  // Reset goes away. Keep keyboard navigation at this rule.
                  database.optConfigs.set(optConfigId, { [key]: [] })
                  summaries[key].current?.focus()
                }}
              >
                {t('resetDiscSetRule', { pieces })}
              </Button>
            )}
          </div>
        ))}
      </div>
      <FilterSwitch
        label={t('allowRainbow')}
        checked={optConfig.allowRainbow}
        onChange={(allowRainbow) =>
          database.optConfigs.set(optConfigId, { allowRainbow })
        }
      />
      <RestoreDefaults fields={['setFilter2', 'setFilter4', 'allowRainbow']} />
      <div className="flex flex-wrap items-end gap-2">
        <div className="grid min-w-48 flex-1 gap-1.5">
          <Label htmlFor={searchId}>{t('findSet')}</Label>
          <Input
            id={searchId}
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="h-11 md:h-9"
          />
        </div>
        <Button
          variant="outline"
          className="h-11 md:h-9"
          disabled={!!query}
          onClick={() => setShowAllSets((v) => !v)}
        >
          {t(showAllSets ? 'showRelevantSets' : 'showAllSets')}
        </Button>
      </div>
      {!visibleSetKeys.length && query && (
        <p role="status">{t('noSetFound')}</p>
      )}
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,24rem),1fr))] gap-x-8">
        {visibleSetKeys.map((key) => (
          <SetRow
            key={key}
            setKey={key}
            numSlot={counts[key]}
            two={setFilter2.includes(key)}
            four={setFilter4.includes(key)}
            recommended={recommended.includes(key)}
            toggle={toggle}
          />
        ))}
      </ul>
    </div>
  )
}

const SetRow = memo(function SetRow({
  setKey,
  numSlot,
  two,
  four,
  recommended,
  toggle,
}: {
  setKey: DiscSetKey
  numSlot: Record<DiscSlotKey, number>
  /** Whether the 2p and 4p rules name this set. */
  two: boolean
  four: boolean
  recommended: boolean
  toggle: ToggleSet
}) {
  const { t } = useTranslation(['page_optimize', 'discNames_gen'])
  const set = t(`discNames_gen:${setKey}`)
  const count = Object.values(numSlot).reduce((sum, n) => sum + n, 0)
  const missing = allDiscSlotKeys.filter((slot) => !numSlot[slot])
  return (
    <li className="flex items-center gap-2 border-t py-1.5">
      <img
        src={discDefIcon(setKey)}
        alt=""
        loading="lazy"
        className="size-9 shrink-0"
      />
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        <p>
          {set}
          {recommended && (
            <>
              {' '}
              <RecommendedIcon />
            </>
          )}
        </p>
        <p className="text-muted-foreground text-sm">
          {recommended && (
            <span className="sr-only">{t('recommended')} · </span>
          )}
          {t('eligibleDiscs', { count })}
          {count > 0 &&
            missing.length > 0 &&
            `, ${t('missingSlots', { count: missing.length, slots: missing.join(', ') })}`}
        </p>
      </div>
      {rules.map(({ key, pieces }) => (
        <FilterToggle
          key={key}
          pressed={pieces === 2 ? two : four}
          aria-label={t('allowDiscSetNamed', { pieces, set })}
          onPressedChange={() => toggle(key, setKey)}
          className="min-w-15 shrink-0"
        >
          {pieces}p
        </FilterToggle>
      ))}
    </li>
  )
})
