import type { ICachedDisc } from '@zenless-companion/zzz/db'
import type { IDisc } from '@zenless-companion/zzz/schema'
import { memo } from 'react'
import { GearCard } from '../Components/GearCard'
import { DiscFace } from './DiscFace'

export const DiscCardObj = memo(function DiscCardObj({
  disc,
  onClick,
  hideOwner = false,
  hideSlot = false,
}: {
  hideOwner?: boolean
  hideSlot?: boolean
} & (
  | { disc: IDisc; onClick?: undefined }
  | { disc: ICachedDisc; onClick?: (id: string) => void }
)) {
  return (
    <GearCard
      location={hideOwner ? '' : disc.location}
      onClick={onClick && (() => onClick((disc as ICachedDisc).id))}
    >
      <DiscFace disc={disc} hideSlot={hideSlot} />
    </GearCard>
  )
})
