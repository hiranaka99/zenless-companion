import { toggleArr } from '@zenless-companion/common/util'
import {
  allDiscSlotKeys,
  type DiscMainStatKey,
  type DiscSlotKey,
  discSlotToMainStatKeys,
} from '@zenless-companion/zzz/consts'
import type { ICachedDisc } from '@zenless-companion/zzz/db'
import {
  OptConfigContext,
  useDatabaseContext,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@zenless-companion/zzz/kit/dropdown-menu'
import { StatDisplay } from '@zenless-companion/zzz/ui/character'
import { cn } from 'cn'
import { ChevronDownIcon } from 'lucide-react'
import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { FilterToggle, RestoreDefaults } from './FilterControls'
import {
  RecommendedIcon,
  RecommendedNote,
  useRecommendedDiscs,
} from './RecommendedDiscs'

type DiscsBySlot = Record<DiscSlotKey, ICachedDisc[]>

/** Which main stats the discs of slots 4 to 6 can have. */
export function MainStatFilter({ discsBySlot }: { discsBySlot: DiscsBySlot }) {
  const { t } = useTranslation('page_optimize')
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <dl
          aria-label={t('searchSettings.eligibleBySlot')}
          className="flex flex-wrap gap-x-5 gap-y-1"
        >
          {allDiscSlotKeys.map((slot) => {
            const count = discsBySlot[slot].length
            return (
              <div key={slot} className="flex gap-1.5">
                <dt className="text-muted-foreground">
                  {t('discSlot', { slot })}
                </dt>
                <dd
                  className={cn('font-semibold', !count && 'text-destructive')}
                >
                  {count}
                </dd>
              </div>
            )
          })}
        </dl>
        <RecommendedNote />
      </div>
      {(['4', '5', '6'] as const).map((slot) => (
        <SlotMainStats key={slot} slot={slot} />
      ))}
      <RestoreDefaults fields={['slot4', 'slot5', 'slot6']} />
    </div>
  )
}

function SlotMainStats({ slot }: { slot: '4' | '5' | '6' }) {
  const { t } = useTranslation('page_optimize')
  const { database } = useDatabaseContext()
  const { optConfigId, optConfig } = useContext(OptConfigContext)
  const field = `slot${slot}` as const
  const recommended = useRecommendedDiscs()[field]
  const all: readonly DiscMainStatKey[] = discSlotToMainStatKeys[slot]
  const allowed = optConfig[field]
  const allow = (keys: readonly DiscMainStatKey[]) =>
    database.optConfigs.set(optConfigId, { [field]: [...keys] })
  const title = t('searchSettings.slot', { slot })
  return (
    <fieldset aria-label={title} className="min-w-0 flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-2">
        <h3 className="mr-2 font-semibold">{title}</h3>
        <Button
          variant="ghost"
          className="h-11 md:h-9"
          disabled={allowed.length === all.length}
          onClick={() => allow(all)}
        >
          {t('allMainStats')}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="h-11 md:h-9">
              {t('onlyMainStat')}
              <ChevronDownIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {all.map((key) => (
              <DropdownMenuItem
                key={key}
                className="min-h-11 md:min-h-8"
                onSelect={() => allow([key])}
              >
                <StatDisplay statKey={key} showPercent />
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="flex flex-wrap gap-2">
        {all.map((key) => (
          <FilterToggle
            key={key}
            pressed={allowed.includes(key)}
            onPressedChange={() => allow(toggleArr(allowed, key))}
          >
            <span className="sr-only">{title}</span>{' '}
            <StatDisplay statKey={key} showPercent />{' '}
            {recommended.includes(key) && (
              <>
                <RecommendedIcon />
                <span className="sr-only">{t('recommended')}</span>
              </>
            )}
          </FilterToggle>
        ))}
      </div>
    </fieldset>
  )
}
