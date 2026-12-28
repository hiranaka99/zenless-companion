import { isDamageRef, withDim } from '@zenless-companion/zzz/formula'
import {
  type ResolvedTargetHit,
  useEquippedValue,
} from '@zenless-companion/zzz/formula-ui'
import {
  ToggleGroup,
  ToggleGroupItem,
} from '@zenless-companion/zzz/kit/toggle-group'
import { useTranslation } from 'react-i18next'
import type { ChangeHit } from './useTargetHits'

export function DimensionSelector({
  hit: { ref, dims: live, reads },
  change,
  damageOnly,
}: {
  hit: ResolvedTargetHit
  change: ChangeHit
  damageOnly?: boolean
}) {
  const { t } = useTranslation('page_optimize')
  const equippedValue = useEquippedValue()
  if (!ref) return null
  // Parry Guard, for one, only deals Daze. Its DMG would be 0 with any gear.
  const dims = live.filter((dim) => {
    if (damageOnly && !isDamageRef({ sheet: ref.sheet, dim })) return false
    const read = reads?.get(dim)
    return (
      dim === ref.dim || ref.sheet === 'stat' || (read && equippedValue(read))
    )
  })
  if (!dims.length || (dims.length === 1 && dims[0] === ref.dim)) return null

  return (
    <ToggleGroup
      type="single"
      variant="outline"
      value={ref.dim}
      aria-label={t('targetMetric')}
      onValueChange={(dim) => {
        if (dim) change((ref) => withDim(ref, dim))
      }}
    >
      {dims.map((dim) => (
        <ToggleGroupItem key={dim} value={dim} className="h-11 lg:h-9">
          {t([`metric.${dim}`, 'unknownMetric'])}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
