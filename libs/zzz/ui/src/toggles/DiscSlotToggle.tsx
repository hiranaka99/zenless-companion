import { handleMultiSelect } from '@zenless-companion/common/util'
import type { DiscSlotKey } from '@zenless-companion/zzz/consts'
import { allDiscSlotKeys } from '@zenless-companion/zzz/consts'
import type { ReactNode } from 'react'
import { FilterGroup, FilterToggle, Tally } from './FilterToggle'

const slotHandler = handleMultiSelect([...allDiscSlotKeys])

export function DiscSlotToggle({
  value,
  totals,
  onChange,
  disabled,
  'aria-label': ariaLabel,
}: {
  onChange: (value: DiscSlotKey[]) => void
  value: DiscSlotKey[]
  totals: Record<DiscSlotKey, ReactNode>
  disabled?: boolean
  'aria-label'?: string
}) {
  return (
    <FilterGroup
      aria-label={ariaLabel}
      className="grid grid-cols-3 gap-1 sm:grid-cols-6"
    >
      {allDiscSlotKeys.map((slotKey) => (
        <FilterToggle
          key={slotKey}
          disabled={disabled}
          filtering={value.length !== allDiscSlotKeys.length}
          pressed={value.includes(slotKey)}
          onPressedChange={() => onChange(slotHandler(value, slotKey))}
        >
          <strong>{slotKey}</strong> <Tally>{totals[slotKey]}</Tally>
        </FilterToggle>
      ))}
    </FilterGroup>
  )
}
