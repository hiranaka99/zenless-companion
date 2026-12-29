import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import type { DiscSlotKey } from '@zenless-companion/zzz/consts'
import type { ICachedDisc } from '@zenless-companion/zzz/db'
import { useDiscSets } from '@zenless-companion/zzz/db-ui'
import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { DiscSetTooltip } from '../GameTooltip'
import { EmptyCompactCard } from '../util'
import { DiscSetName } from './DiscTrans'

export const DiscSetCardCompact = memo(function DiscSetCardCompact({
  discs,
}: {
  discs: Record<DiscSlotKey, ICachedDisc | undefined>
}) {
  const { t } = useTranslation('disc')
  const sets = Object.entries(useDiscSets(discs))
  if (!sets.length) return <EmptyCompactCard placeholder={t('noActiveSets')} />
  return (
    <div className="flex h-full w-full flex-col justify-center divide-y rounded-lg bg-card px-3 py-1 text-card-foreground">
      {sets.map(([key, count]) => (
        <DiscSetTooltip key={key} setKey={key} pieces={count}>
          <div className="flex min-h-12 items-center gap-3 py-1.5">
            <img
              alt=""
              src={discDefIcon(key)}
              loading="lazy"
              decoding="async"
              style={{ width: 36, height: 36 }}
            />
            <span className="min-w-0 flex-1 text-sm leading-5 [overflow-wrap:anywhere]">
              <DiscSetName setKey={key} />
            </span>
            <span className="font-semibold text-heading">{count}</span>
          </div>
        </DiscSetTooltip>
      ))}
    </div>
  )
})
