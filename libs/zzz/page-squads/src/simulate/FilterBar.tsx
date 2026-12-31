import { FilterGroup, FilterToggle } from '@zenless-companion/zzz/ui/toggles'
import type { ReactNode } from 'react'
import type { Filters, Layer } from './filters'

/** What to show, of the things that this fight has */
export function FilterBar({
  label,
  choices,
  filters: { hidden, onChange },
}: {
  label: string
  choices: { layer: Layer; icon?: ReactNode; name: string }[]
  filters: Filters
}) {
  return (
    !!choices.length && (
      <FilterGroup aria-label={label} className="flex flex-wrap gap-1.5">
        {choices.map(({ layer, icon, name }) => (
          <FilterToggle
            key={layer}
            filtering
            pressed={!hidden.includes(layer)}
            onPressedChange={(shown) =>
              onChange(
                shown
                  ? hidden.filter((other) => other !== layer)
                  : [...hidden, layer]
              )
            }
          >
            {icon}
            {name}
          </FilterToggle>
        ))}
      </FilterGroup>
    )
  )
}
