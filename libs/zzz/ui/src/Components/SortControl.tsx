import { Button } from '@zenless-companion/zzz/kit/button'
import { MenuButton } from '@zenless-companion/zzz/kit/menu-button'
import { cn } from 'cn'
import { ArrowDownWideNarrowIcon, ArrowUpNarrowWideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** What a list is sorted by, and in which direction. */
export function SortControl<Key extends string>({
  sortKeys,
  value,
  onChange,
  ascending,
  onChangeAsc,
  variant = 'ghost',
  buttonClassName,
}: {
  sortKeys: readonly Key[]
  value: Key
  onChange: (value: Key) => void
  ascending: boolean
  /** Leaves out the direction where the table's heading shows it. */
  onChangeAsc?: (value: boolean) => void
  variant?: 'ghost' | 'outline'
  buttonClassName?: string
}) {
  const { t } = useTranslation(['ui', 'disc'])
  const direction = ascending
    ? t('ascending', 'Ascending')
    : t('descending', 'Descending')
  const Icon = ascending ? ArrowUpNarrowWideIcon : ArrowDownWideNarrowIcon
  const label = (key: Key) => t(`sortMap.${key as string}`)
  return (
    <fieldset aria-label={t('disc:sortBy')} className="flex gap-1">
      <MenuButton
        variant={variant}
        className={buttonClassName}
        value={value}
        onSelect={onChange}
        choices={sortKeys.map((key) => ({ value: key, label: label(key) }))}
      >
        {label(value)}
      </MenuButton>
      {onChangeAsc && (
        <Button
          variant={variant}
          size="icon"
          aria-label={direction}
          title={direction}
          onClick={() => onChangeAsc(!ascending)}
          className={cn('pointer-coarse:size-11', buttonClassName)}
        >
          <Icon />
        </Button>
      )}
    </fieldset>
  )
}
