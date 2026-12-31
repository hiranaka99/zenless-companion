import type { Marker, Move } from '@zenless-companion/zzz/simulation'
import { cn } from 'cn'
import { useTranslation } from 'react-i18next'
import { useNames } from '../useNames'
import { clock, useFormats } from './format'
import { skillIcon } from './skills'
import type { MoveNames } from './useMoveNames'

/** The button that the game shows for a skill */
export function SkillIcon({ move }: { move: Move }) {
  const src = skillIcon(move)
  return src && <img src={src} alt="" className="block size-4.5 shrink-0" />
}

/** Says when a marker is, what it is, whose and how much damage it did */
export function useMarkerText(moveName: MoveNames, digits = 0) {
  const { t } = useTranslation(['page_simulate', 'sheet'])
  const formats = useFormats()
  const names = useNames()
  return (marker: Marker) => {
    const { atMs, actor } = marker
    const damage = formats.damage(marker.damage)
    const parts = [clock(atMs, digits)]
    if (marker.type === 'reaction')
      parts.push(
        t(`markers.${marker.kind}`),
        names.agent(actor),
        t('markers.attributeDamage', {
          damage,
          attribute: t(`sheet:attributes.${marker.attribute}`),
        })
      )
    else {
      const { move, count } = marker
      const name = moveName(move)
      parts.push(
        count > 1 ? t('rotation.times', { name, count }) : name,
        names.agent(actor)
      )
      // Some only support.
      if (marker.damage >= 0.5) parts.push(t('result.damage', { damage }))
    }
    return parts.join(' · ')
  }
}

/** The marks as text, for screen readers */
export function MarkerList({
  label,
  texts,
  className,
}: {
  label: string
  texts: string[]
  className?: string
}) {
  return (
    <ul aria-label={label} className={cn('sr-only', className)}>
      {texts.map((text, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: markers are positions in time
        <li key={i}>{text}</li>
      ))}
    </ul>
  )
}
