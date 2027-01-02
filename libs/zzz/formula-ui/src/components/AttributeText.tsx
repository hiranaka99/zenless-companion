import type { AttributeColor } from '@zenless-companion/zzz/kit/agent-figure'
import type { ReactNode } from 'react'

export const attributeTextClass: Record<AttributeColor, string> = {
  fire: 'text-fire',
  ice: 'text-ice',
  electric: 'text-electric',
  frost: 'text-frost',
  physical: 'text-physical',
  ether: 'text-ether',
  wind: 'text-wind',
  lumiflux: 'text-lumiflux',
}

/** Text about one Attribute, in its colour */
export function AttributeText({
  attribute,
  children,
}: {
  attribute: AttributeColor | undefined
  children: ReactNode
}) {
  return (
    <span className={attribute && attributeTextClass[attribute]}>
      {children}
    </span>
  )
}
