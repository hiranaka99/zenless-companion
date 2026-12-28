import type { ButtonGroupProps } from '@mui/material'
import { Button, ButtonGroup, MenuItem } from '@mui/material'
import { ArrowDownWideNarrowIcon, ArrowUpNarrowWideIcon } from 'lucide-react'
import { Trans, useTranslation } from 'react-i18next'
import { DropdownButton } from './DropdownButton'

// Assumes that all the sortKeys has corresponding translations in ui.json sortMap
export function SortByButton<Key extends string>({
  sortKeys,
  value,
  onChange,
  ascending,
  onChangeAsc,
  compact = false,
  focusMenu = false,
  ...props
}: Omit<ButtonGroupProps, 'onChange'> & {
  sortKeys: Key[]
  value: Key
  onChange: (value: Key) => void
  ascending: boolean
  onChangeAsc: (value: boolean) => void
  compact?: boolean
  focusMenu?: boolean
}) {
  const { t } = useTranslation('ui')
  const direction = ascending
    ? t('ascending', 'Ascending')
    : t('descending', 'Descending')
  const DirectionIcon = ascending
    ? ArrowUpNarrowWideIcon
    : ArrowDownWideNarrowIcon
  return (
    <div className="flex items-center gap-2">
      {!compact && (
        <Trans t={t} i18nKey="sortBy">
          Sort by:{' '}
        </Trans>
      )}
      <ButtonGroup variant="outlined" color="inherit" {...props}>
        <DropdownButton
          focusMenu={focusMenu}
          title={
            <Trans t={t} i18nKey={`sortMap.${value}`}>
              {{ value: t(`sortMap.${value as string}`) }}
            </Trans>
          }
        >
          {sortKeys.map((key) => (
            <MenuItem
              key={key}
              selected={value === key}
              disabled={value === key}
              onClick={() => onChange(key)}
            >
              {t(`sortMap.${key as string}`)}
            </MenuItem>
          ))}
        </DropdownButton>
        <Button
          onClick={() => onChangeAsc(!ascending)}
          aria-label={compact ? direction : undefined}
          title={compact ? direction : undefined}
          sx={compact ? { '& .MuiButton-startIcon': { m: 0 } } : undefined}
          startIcon={<DirectionIcon className="size-5" aria-hidden />}
        >
          {!compact && direction}
        </Button>
      </ButtonGroup>
    </div>
  )
}
