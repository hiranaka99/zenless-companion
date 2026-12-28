import { createIcon, type IconProps } from '@zenless-companion/common/svgicons'
import { useId } from 'react'

/** Rows of a long list can show the same `inline` element on every mount. */
export function createStatIcon(...args: Parameters<typeof createIcon>) {
  const Icon = createIcon(...args)
  return Object.assign(Icon, { inline: <Icon /> })
}

type GradientIcon = {
  x1: number
  y1: number
  x2: number
  y2: number
  gradientTransform?: string
  stops: [offset: number, color: string][]
  d: string
  transform?: string
}

/**
 * An icon that paints with its own gradient. `url(#id)` finds the first copy in
 * the document, which paints nothing while that copy is hidden, so every
 * mounted icon needs an id of its own.
 */
export function createGradientIcon(
  name: string,
  { stops, d, transform, ...gradient }: GradientIcon
) {
  const colors = stops.map(([offset, stopColor]) => (
    <stop key={offset} offset={offset} style={{ stopColor, stopOpacity: 1 }} />
  ))
  const Glyph = createIcon(<svg viewBox="0 0 24 24" />, name)
  function Icon(props: IconProps) {
    const id = useId()
    return (
      <Glyph {...props}>
        <defs>
          <linearGradient id={id} gradientUnits="userSpaceOnUse" {...gradient}>
            {colors}
          </linearGradient>
        </defs>
        <path fill={`url(#${id})`} d={d} transform={transform} />
      </Glyph>
    )
  }
  Icon.displayName = Glyph.displayName
  return Object.assign(Icon, { inline: <Icon /> })
}
