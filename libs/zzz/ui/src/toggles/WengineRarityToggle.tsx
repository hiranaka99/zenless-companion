import { handleMultiSelect } from '@zenless-companion/common/util'
import type { WengineRarityKey } from '@zenless-companion/zzz/consts'
import { allWengineRarityKeys } from '@zenless-companion/zzz/consts'
import { cn } from 'cn'
import type { ReactNode } from 'react'
import { FilterToggle, Tally } from './FilterToggle'

const rarityHandler = handleMultiSelect([...allWengineRarityKeys])

export function WengineRarityToggle({
  value,
  totals,
  onChange,
  fullWidth,
  className,
}: {
  onChange: (value: WengineRarityKey[]) => void
  value: WengineRarityKey[]
  totals: Record<WengineRarityKey, ReactNode>
  fullWidth?: boolean
  className?: string
  /** No longer used. Style it with `className`. */
  sx?: unknown
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a set of buttons, not a form
    <div
      role="group"
      className={cn(
        'flex gap-1 max-sm:w-full',
        fullWidth && 'w-full',
        className
      )}
    >
      {allWengineRarityKeys.map((rarity) => (
        <FilterToggle
          key={rarity}
          filtering={value.length !== allWengineRarityKeys.length}
          pressed={value.includes(rarity)}
          onPressedChange={() => onChange(rarityHandler(value, rarity))}
          style={{ flexGrow: 1 }}
          className="sm:min-w-20"
        >
          <strong>{rarity}</strong> <Tally>{totals[rarity]}</Tally>
        </FilterToggle>
      ))}
    </div>
  )
}
