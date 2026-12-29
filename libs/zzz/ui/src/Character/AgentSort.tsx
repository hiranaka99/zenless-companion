import { Button } from '@zenless-companion/zzz/kit/button'
import { MenuButton } from '@zenless-companion/zzz/kit/menu-button'
import { ArrowDownWideNarrowIcon, ArrowUpNarrowWideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { type CharacterSortKey, characterSortMap } from './CharacterSort'

const choices = Object.keys(characterSortMap) as CharacterSortKey[]

export function AgentSort({
  value,
  onChange,
  ascending,
  onChangeAsc,
}: {
  value: CharacterSortKey
  onChange: (value: CharacterSortKey) => void
  ascending: boolean
  onChangeAsc: (ascending: boolean) => void
}) {
  const { t } = useTranslation('ui')
  const direction = ascending
    ? t('ascending', 'Ascending')
    : t('descending', 'Descending')
  return (
    <div className="flex gap-1">
      <MenuButton
        className="h-11 md:h-9"
        value={value}
        onSelect={onChange}
        choices={choices.map((key) => ({
          value: key,
          label: t(`sortMap.${key}`),
        }))}
      >
        {t(`sortMap.${value}`)}
      </MenuButton>
      <Button
        variant="outline"
        title={direction}
        aria-label={direction}
        onClick={() => onChangeAsc(!ascending)}
        className="size-11 md:size-9"
      >
        {ascending ? <ArrowUpNarrowWideIcon /> : <ArrowDownWideNarrowIcon />}
      </Button>
    </div>
  )
}
