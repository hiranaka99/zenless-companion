import { allPhaseKeys, type PhaseKey } from '@zenless-companion/zzz/consts'
import { MenuButton } from '@zenless-companion/zzz/kit/menu-button'
import { useTranslation } from 'react-i18next'

export function PhaseDropdown({
  phase,
  setPhase,
}: {
  phase: PhaseKey
  setPhase: (r: PhaseKey) => void
}) {
  const { t } = useTranslation('ui')
  const label = (value: PhaseKey) => t('phase', { value })
  return (
    <MenuButton
      value={phase}
      onSelect={setPhase}
      choices={allPhaseKeys.map((value) => ({ value, label: label(value) }))}
    >
      {label(phase)}
    </MenuButton>
  )
}
