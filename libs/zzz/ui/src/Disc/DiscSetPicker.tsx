import { toggleArr } from '@zenless-companion/common/util'
import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import { allDiscSetKeys, type DiscSetKey } from '@zenless-companion/zzz/consts'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@zenless-companion/zzz/kit/command'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@zenless-companion/zzz/kit/popover'
import { cn } from 'cn'
import { CheckIcon, ChevronDownIcon } from 'lucide-react'
import { type ReactNode, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CountBadge } from '../Components/CommandBar'

/** A searchable list of the disc sets. */
function DiscSetCommand({
  label,
  picked,
  onPick,
  totals,
}: {
  label: string
  picked: readonly DiscSetKey[]
  onPick: (key: DiscSetKey) => void
  totals?: Record<DiscSetKey, number>
}) {
  const { t } = useTranslation(['disc', 'discNames_gen'])
  const sets = useMemo(
    () =>
      allDiscSetKeys
        .map((key) => ({ key, name: t(`discNames_gen:${key}`) }))
        .sort(
          (a, b) =>
            Number(!!totals?.[b.key]) - Number(!!totals?.[a.key]) ||
            a.name.localeCompare(b.name)
        ),
    [t, totals]
  )
  return (
    <Command
      label={label}
      // Keep the order of the names while the player types.
      filter={(name, search) =>
        Number(name.toLowerCase().includes(search.trim().toLowerCase()))
      }
      className="bg-transparent"
    >
      <CommandInput
        aria-label={label}
        placeholder={label}
        className="text-base md:text-[0.9375rem]"
      />
      <CommandList className="max-h-[min(22rem,50dvh)]">
        <CommandEmpty>{t('gear.noSets')}</CommandEmpty>
        <CommandGroup>
          {sets.map(({ key, name }) => {
            const checked = picked.includes(key)
            return (
              <CommandItem
                key={key}
                value={name}
                aria-checked={checked}
                onSelect={() => onPick(key)}
                className="text-[0.9375rem] pointer-coarse:min-h-11"
              >
                <CheckIcon
                  aria-hidden
                  className={cn('text-primary!', !checked && 'invisible')}
                />
                <img
                  alt=""
                  src={discDefIcon(key)}
                  loading="lazy"
                  decoding="async"
                  style={{ width: 28, height: 28 }}
                />
                <span className="min-w-0 flex-1">{name}</span>{' '}
                {totals && (
                  <span className="text-muted-foreground tabular-nums">
                    {totals[key]}
                  </span>
                )}
              </CommandItem>
            )
          })}
        </CommandGroup>
      </CommandList>
    </Command>
  )
}

/** Chooses any number of sets to filter by. */
export function DiscSetFilter({
  discSetKeys,
  setDiscSetKeys,
  totals,
}: {
  discSetKeys: DiscSetKey[]
  setDiscSetKeys: (keys: DiscSetKey[]) => void
  totals: Record<DiscSetKey, number>
}) {
  const { t } = useTranslation('disc')
  return (
    <DiscSetCommand
      label={t('autocompleteLabels.sets')}
      picked={discSetKeys}
      onPick={(key) => setDiscSetKeys(toggleArr(discSetKeys, key))}
      totals={totals}
    />
  )
}

/** The set of one disc. */
export function DiscSetSelect({
  discSetKey,
  setDiscSetKey,
  disabled,
}: {
  discSetKey: DiscSetKey | ''
  /** Gets nothing when the player picks the current set again. */
  setDiscSetKey: (key: DiscSetKey | '') => void
  disabled: boolean
}) {
  const { t } = useTranslation(['disc', 'discNames_gen'])
  const [open, setOpen] = useState(false)
  const valueId = useId()
  const label = discSetKey ? t('autocompleteLabels.set') : t('editor.chooseSet')
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label={label}
          aria-describedby={discSetKey && valueId}
          disabled={disabled}
          className="h-11 w-full justify-start px-3 text-[0.9375rem]"
        >
          {discSetKey && (
            <img
              alt=""
              src={discDefIcon(discSetKey)}
              style={{ width: 28, height: 28 }}
            />
          )}
          <span id={valueId} className="min-w-0 truncate">
            {discSetKey ? t(`discNames_gen:${discSetKey}`) : label}
          </span>
          <ChevronDownIcon aria-hidden className="ml-auto opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label={label}
        className="w-(--radix-popover-trigger-width) min-w-72 p-0"
      >
        <DiscSetCommand
          label={t('autocompleteLabels.sets')}
          picked={discSetKey ? [discSetKey] : []}
          onPick={(key) => {
            setDiscSetKey(key === discSetKey ? '' : key)
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

/** A button in the bar that opens one filter. */
export function FilterPopover({
  label,
  activeCount = 0,
  children,
  className,
}: {
  label: string
  activeCount?: number
  children: ReactNode
  className?: string
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="pointer-coarse:h-11">
          {label}
          {!!activeCount && (
            <>
              {' '}
              <CountBadge count={activeCount} />
            </>
          )}
          <ChevronDownIcon aria-hidden className="opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        collisionPadding={16}
        aria-label={label}
        className={cn('w-96 max-w-[calc(100vw-2rem)] p-0', className)}
      >
        {children}
      </PopoverContent>
    </Popover>
  )
}
