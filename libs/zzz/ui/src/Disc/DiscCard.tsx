import type { ICachedDisc } from '@zenless-companion/zzz/db'
import type { IDisc } from '@zenless-companion/zzz/schema'
import { type JSX, memo } from 'react'
import { useTranslation } from 'react-i18next'
import { GearCard, GearEditButton } from '../Components/GearCard'
import { DiscFace } from './DiscFace'

export const DiscCardObj = memo(function DiscCardObj({
  disc,
  onClick,
  onEdit,
  extraButtons,
}: {
  onEdit?: () => void
  extraButtons?: JSX.Element
} & (
  | { disc: IDisc; onClick?: undefined }
  | { disc: ICachedDisc; onClick: (id: string) => void }
  | { disc: ICachedDisc; onClick?: (id: string) => void }
)) {
  const { t } = useTranslation('disc')
  return (
    <GearCard
      location={disc.location}
      onClick={onClick && (() => onClick((disc as ICachedDisc).id))}
      actions={
        (onEdit || extraButtons) && (
          <>
            {onEdit && <GearEditButton label={t('edit')} onEdit={onEdit} />}
            {extraButtons}
          </>
        )
      }
    >
      <DiscFace disc={disc} />
    </GearCard>
  )
})
