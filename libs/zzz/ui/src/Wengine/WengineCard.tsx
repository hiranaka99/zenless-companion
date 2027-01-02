import { useWengine } from '@zenless-companion/zzz/db-ui'
import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { LocationAutocomplete } from '../Character/LocationAutocomplete'
import { GearCard, GearEditButton } from '../Components/GearCard'
import { useGearMoves } from '../GearMove'
import { WengineFace } from './WengineFace'

export const WengineCard = memo(function WengineCard({
  wengineId,
  onEdit,
  onClick,
  hideOwner = false,
}: {
  wengineId: string
  onEdit?: (id: string) => void
  onClick?: (id: string) => void
  hideOwner?: boolean
}) {
  const { t } = useTranslation(['page_wengine', 'wengineNames_gen'])
  const { moveWengine } = useGearMoves()
  const wengine = useWengine(wengineId)
  if (!wengine) return null
  const { key, level, phase, location } = wengine
  const copy = { name: t(`wengineNames_gen:${key}`), level, phase }
  return (
    <GearCard
      location={hideOwner ? '' : location}
      onClick={onClick && (() => onClick(wengineId))}
      ownerControl={
        !hideOwner && (
          <LocationAutocomplete
            aria-label={t('card.owner', copy)}
            locKey={location}
            setLocKey={(location) => moveWengine(wengineId, location)}
          />
        )
      }
      actions={
        onEdit && (
          <GearEditButton
            label={t('card.edit', copy)}
            onEdit={() => onEdit(wengineId)}
          />
        )
      }
    >
      <WengineFace wengine={wengine} />
    </GearCard>
  )
})
