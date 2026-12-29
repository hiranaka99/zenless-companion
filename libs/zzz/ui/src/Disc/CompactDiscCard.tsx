import type { DiscSlotKey } from '@zenless-companion/zzz/consts'
import type { ICachedDisc } from '@zenless-companion/zzz/db'
import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { GearCard, GearOwner } from '../Components/GearCard'
import { StatHighlightRules } from '../context/StatHighlight'
import { EmptyCompactCard } from '../util'
import { DiscFace } from './DiscFace'

export const CompactDiscCard = memo(function CompactDiscCard({
  disc,
  slotKey,
  hideOwner = false,
  onClick,
}: {
  disc?: ICachedDisc
  slotKey: DiscSlotKey
  /** For the page of the Agent who has it. */
  hideOwner?: boolean
  onClick?: () => void
}) {
  const { t } = useTranslation('disc')
  if (!disc)
    return (
      <EmptyCompactCard
        placeholder={t('discSlot', { slotKey })}
        onClick={onClick}
      />
    )
  return (
    <>
      <StatHighlightRules />
      <GearCard location="" onClick={onClick}>
        <DiscFace
          disc={disc}
          hideMaxLevel
          meta={!hideOwner && <GearOwner location={disc.location} />}
        />
      </GearCard>
    </>
  )
})
