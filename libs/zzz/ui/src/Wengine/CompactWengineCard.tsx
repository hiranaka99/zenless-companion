import type { ICachedWengine } from '@zenless-companion/zzz/db'
import { useTranslation } from 'react-i18next'
import { GearCard } from '../Components/GearCard'
import { StatHighlightRules } from '../context/StatHighlight'
import { EmptyCompactCard } from '../util'
import { WengineFace } from './WengineFace'

export function CompactWengineCard({
  wengine,
  onClick,
}: {
  wengine: ICachedWengine | undefined
  onClick?: () => void
}) {
  const { t } = useTranslation('page_wengine')
  if (!wengine)
    return <EmptyCompactCard placeholder={t('notEquipped')} onClick={onClick} />
  return (
    <>
      <StatHighlightRules />
      <GearCard location="" onClick={onClick}>
        <WengineFace wengine={wengine} nameArt />
      </GearCard>
    </>
  )
}
