import { Button } from '@zenless-companion/zzz/kit/button'
import { ArrowDownWideNarrowIcon, ArrowUpNarrowWideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { GearMenu } from './GearMenu'

/** What a list is sorted by, and in which direction. */
export function SortControl<Key extends string>({
  sortKeys,
  value,
  onChange,
  ascending,
  onChangeAsc,
}: {
  sortKeys: readonly Key[]
  value: Key
  onChange: (value: Key) => void
  ascending: boolean
  /** Leaves out the direction where the table's heading shows it. */
  onChangeAsc?: (value: boolean) => void
}) {
  const { t } = useTranslation(['ui', 'disc'])
  const direction = ascending
    ? t('ascending', 'Ascending')
    : t('descending', 'Descending')
  const Icon = ascending ? ArrowUpNarrowWideIcon : ArrowDownWideNarrowIcon
  const label = (key: Key) => t(`sortMap.${key as string}`)
  return (
    <fieldset aria-label={t('disc:sortBy')} className="flex gap-1">
      <GearMenu
        variant="ghost"
        value={value}
        onSelect={onChange}
        choices={sortKeys.map((key) => ({ value: key, label: label(key) }))}
      >
        {label(value)}
      </GearMenu>
      {onChangeAsc && (
        <Button
          variant="ghost"
          size="icon"
          aria-label={direction}
          title={direction}
          onClick={() => onChangeAsc(!ascending)}
          className="pointer-coarse:size-11"
        >
          <Icon />
        </Button>
      )}
    </fieldset>
  )
}
