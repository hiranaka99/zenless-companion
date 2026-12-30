import {
  rarityDefIcon,
  specialtyDefIcon,
} from '@zenless-companion/zzz/assets/common'
import type { AttributeKey, CharacterKey } from '@zenless-companion/zzz/consts'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import { ElementIcon } from '@zenless-companion/zzz/svgicons/element'
import { cn } from 'cn'

export function AttributeIcon({ attribute }: { attribute: AttributeKey }) {
  return (
    <ElementIcon
      ele={attribute}
      iconProps={{
        style: {
          width: '1.25em',
          height: '1.25em',
          fontSize: 'inherit',
          color: `var(--${attribute})`,
        },
      }}
    />
  )
}

/** Rank, attribute and specialty, for where another place says them as text. */
export function AgentIcons({
  characterKey,
  className,
}: {
  characterKey: CharacterKey
  className?: string
}) {
  const { rarity, attribute, specialty } = getCharacterMeta(characterKey)
  // Without `max-w-none`, a table takes the images for as narrow as it likes.
  const image = {
    loading: 'lazy',
    decoding: 'async',
    style: { width: '1.25em', height: '1.25em' },
    className: 'max-w-none',
  } as const
  return (
    <span className={cn('flex shrink-0 items-center gap-1', className)}>
      <img {...image} alt="" src={rarityDefIcon(rarity)} />
      <AttributeIcon attribute={attribute} />
      <img {...image} alt="" src={specialtyDefIcon(specialty)} />
    </span>
  )
}
