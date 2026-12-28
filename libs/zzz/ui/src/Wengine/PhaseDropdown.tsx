import { allPhaseKeys, type PhaseKey } from '@zenless-companion/zzz/consts'
import { useTranslation } from 'react-i18next'
import { GearMenu } from '../Components/GearMenu'

export function PhaseDropdown({
  phase,
  setPhase,
}: {
  phase: PhaseKey
  setPhase: (r: PhaseKey) => void
  /** Has no effect. The menu always takes the focus. */
  focusMenu?: boolean
}) {
  const { t } = useTranslation('ui')
  const label = (value: PhaseKey) => t('phase', { value })
  return (
    <GearMenu
      value={phase}
      onSelect={setPhase}
      choices={allPhaseKeys.map((value) => ({ value, label: label(value) }))}
    >
      {label(phase)}
    </GearMenu>
  )
}
