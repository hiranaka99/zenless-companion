import type { LocationKey } from '@zenless-companion/zzz/consts'
import { useWengine } from '@zenless-companion/zzz/db-ui'
import type { IWengine } from '@zenless-companion/zzz/schema'
import { type JSX, memo } from 'react'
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
  const { moveWengine } = useGearMoves()
  const wengine = useWengine(wengineId)
  if (!wengine) return null
  return (
    <WengineCardObj
      wengine={wengine}
      onEdit={onEdit && (() => onEdit(wengineId))}
      setLocation={
        hideOwner ? undefined : (location) => moveWengine(wengineId, location)
      }
      onClick={onClick && (() => onClick(wengineId))}
    />
  )
})
export function WengineCardObj({
  wengine,
  onClick,
  onEdit,
  setLocation,
  extraButtons,
}: {
  wengine: IWengine
  onClick?: () => void
  onEdit?: () => void
  setLocation?: (lk: LocationKey) => void
  extraButtons?: JSX.Element
}) {
  const { t } = useTranslation(['page_wengine', 'wengineNames_gen'])
  const { key, level, phase, location } = wengine
  const copy = { name: t(`wengineNames_gen:${key}`), level, phase }

  return (
    <GearCard
      location={setLocation ? location : ''}
      onClick={onClick}
      ownerControl={
        setLocation && (
          <LocationAutocomplete
            aria-label={t('card.owner', copy)}
            locKey={location}
            setLocKey={setLocation}
          />
        )
      }
      actions={
        (onEdit || extraButtons) && (
          <>
            {onEdit && (
              <GearEditButton label={t('card.edit', copy)} onEdit={onEdit} />
            )}
            {extraButtons}
          </>
        )
      }
    >
      <WengineFace wengine={wengine} />
    </GearCard>
  )
}
