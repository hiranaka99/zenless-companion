import { potentialLimits } from '@zenless-companion/zzz/consts'
import { MenuButton } from '@zenless-companion/zzz/kit/menu-button'
import { useTranslation } from 'react-i18next'

export function PotentialSelect({
  potential,
  setPotential,
}: {
  potential: number
  setPotential: (potential: number) => void
}) {
  const { t } = useTranslation('page_characters')
  const label = (level: number) => t('potential', { level })
  return (
    <MenuButton
      className="h-11 w-full"
      value={potential}
      onSelect={setPotential}
      choices={potentialLimits.map((level) => ({
        value: level,
        label: label(level),
      }))}
    >
      {label(potential)}
    </MenuButton>
  )
}
