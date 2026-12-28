import {
  type CSSProperties,
  cloneElement,
  type ReactElement,
  type SVGProps,
} from 'react'

type IconStyle = Pick<
  CSSProperties,
  | 'background'
  | 'border'
  | 'borderRadius'
  | 'color'
  | 'fill'
  | 'fontSize'
  | 'height'
  | 'width'
>

export type IconProps = Omit<SVGProps<SVGSVGElement>, 'fontSize' | 'ref'> & {
  /** Icons are always as large as the text around them. */
  fontSize?: 'inherit'
  /** Plain CSS for callers from before the move to Tailwind. */
  sx?: IconStyle
}

type Glyph = ReactElement<SVGProps<SVGSVGElement>>

const inlineProps = {
  'aria-hidden': true,
  focusable: false,
  width: '1em',
  height: '1em',
} as const

// Tailwind makes every svg a block.
const inlineStyle = {
  display: 'inline-block',
  flexShrink: 0,
  verticalAlign: '-10%',
} as const

/** An icon in the colour and size of the text around it. */
export function createIcon(glyph: Glyph, name: string) {
  const svg =
    glyph.type === 'svg' ? glyph : <svg viewBox="0 0 24 24">{glyph}</svg>
  function Icon({ fontSize: _, sx, style, ...props }: IconProps) {
    return cloneElement(svg, {
      fill: 'currentColor',
      'data-testid': `${name}Icon`,
      ...inlineProps,
      ...props,
      style: { ...inlineStyle, ...sx, ...style },
    } as SVGProps<SVGSVGElement>)
  }
  Icon.displayName = `${name}Icon`
  return Icon
}
