import { handleMultiSelect } from '@zenless-companion/common/util'
import {
  rarityDefIcon,
  specialtyDefIcon,
} from '@zenless-companion/zzz/assets/common'
import type {
  AttributeKey,
  CharacterRarityKey,
  SpecialtyKey,
} from '@zenless-companion/zzz/consts'
import {
  allAttributeKeys,
  allCharacterRarityKeys,
  allSpecialtyKeys,
} from '@zenless-companion/zzz/consts'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from '@zenless-companion/zzz/kit/sheet'
import { ElementIcon } from '@zenless-companion/zzz/svgicons/element'
import { cn } from 'cn'
import { SlidersHorizontalIcon, XIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useBelow } from '../Components/useBelow'
import { FilterGroup, FilterIcon, FilterToggle, Tally } from './FilterToggle'

/** Whether `CharacterFilters` is a button that opens a sheet. */
export const useNarrowFilters = () => useBelow('md')

/** The filters in a row, and on a phone in a sheet behind a button. */
export function CharacterFilters({
  count,
  activeCount,
  onReset,
  children,
}: {
  count: ReactNode
  activeCount: number
  onReset: () => void
  children: ReactNode
}) {
  const { t } = useTranslation('ui')
  if (!useNarrowFilters())
    return <div className="flex flex-wrap gap-x-5 gap-y-2">{children}</div>
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline" className="h-11">
          <SlidersHorizontalIcon />
          {t('filters')}
          {!!activeCount && (
            <>
              {' '}
              <span className="font-bold text-primary">{activeCount}</span>
            </>
          )}
        </Button>
      </SheetTrigger>
      <SheetContent
        aria-describedby={undefined}
        showCloseButton={false}
        className="w-full max-w-md gap-0"
      >
        <div className="flex items-center gap-2 border-b py-2 pr-2 pl-4">
          <SheetTitle className="font-display font-normal text-3xl text-heading">
            {t('filters')}
          </SheetTitle>
          {count}
          <Button variant="ghost" onClick={onReset} className="ml-auto h-11">
            {t('reset')}
          </Button>
          <SheetClose asChild>
            <Button variant="ghost" aria-label={t('close')} className="size-11">
              <XIcon />
            </Button>
          </SheetClose>
        </div>
        <div className="flex flex-col gap-6 overflow-y-auto p-4">
          {children}
        </div>
      </SheetContent>
    </Sheet>
  )
}

type FilterProps<Key extends string> = {
  value: Key[]
  onChange: (value: Key[]) => void
  totals: Record<Key, number | string>
  /** Keeps the icons in a row on a phone, instead of the names in a grid. */
  compact?: boolean
}

function CharacterFilterToggle<Key extends string>({
  label,
  keys,
  name,
  icon,
  value,
  onChange,
  totals,
  compact = false,
}: FilterProps<Key> & {
  label: string
  keys: readonly Key[]
  name: (key: Key) => string
  icon: (key: Key) => ReactNode
}) {
  const { t } = useTranslation('page_characters')
  const narrow = useNarrowFilters() && !compact
  const toggle = handleMultiSelect([...keys])
  return (
    <FilterGroup
      aria-label={label}
      className={
        narrow ? 'grid grid-cols-2 gap-2' : 'flex flex-wrap items-center gap-1'
      }
    >
      {(narrow || compact) && (
        <span
          aria-hidden
          className={cn(
            'text-muted-foreground text-sm',
            narrow ? 'col-span-2' : 'basis-full'
          )}
        >
          {label}
        </span>
      )}
      {keys.map((key) => {
        const title = name(key)
        const filtering = value.length !== keys.length
        return (
          <FilterToggle
            key={key}
            title={title}
            aria-label={t('filter.option', { name: title, tally: totals[key] })}
            filtering={filtering}
            // Nobody would be left. A choice made earlier can still be undone.
            disabled={
              !Number(totals[key]) && !(filtering && value.includes(key))
            }
            pressed={value.includes(key)}
            onPressedChange={() => onChange(toggle(value, key))}
            className={narrow ? 'justify-start px-3' : undefined}
          >
            {icon(key)}
            {narrow && <span className="mr-auto">{title}</span>}
            <Tally>{totals[key]}</Tally>
          </FilterToggle>
        )
      })}
    </FilterGroup>
  )
}

export function CharSpecialtyToggle(props: FilterProps<SpecialtyKey>) {
  const { t } = useTranslation('page_wengine')
  return (
    <CharacterFilterToggle
      {...props}
      keys={allSpecialtyKeys}
      label={t('specialty.label')}
      name={(key) => t(`specialty.${key}`)}
      icon={(key) => <FilterIcon src={specialtyDefIcon(key)} />}
    />
  )
}

export function ElementToggle(props: FilterProps<AttributeKey>) {
  const { t } = useTranslation(['page_characters', 'sheet'])
  return (
    <CharacterFilterToggle
      {...props}
      keys={allAttributeKeys}
      label={t('filter.attribute')}
      name={(key) => t(`sheet:attributes.${key}`)}
      icon={(key) => (
        <ElementIcon
          ele={key}
          iconProps={{ style: { fontSize: '1.4em', color: `var(--${key})` } }}
        />
      )}
    />
  )
}

export function CharacterRarityToggle(props: FilterProps<CharacterRarityKey>) {
  const { t } = useTranslation('page_characters')
  return (
    <CharacterFilterToggle
      {...props}
      keys={allCharacterRarityKeys}
      label={t('filter.rank')}
      name={(rank) => t('filter.rankName', { rank })}
      icon={(key) => (
        <FilterIcon src={rarityDefIcon(key)} aspectRatio="336 / 348" />
      )}
    />
  )
}
