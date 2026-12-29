import type { ComponentProps } from 'react'

function channels(hex: string) {
  return [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))
}

// WCAG relative luminance of an sRGB colour.
function luminance(rgb: number[]) {
  const [r, g, b] = rgb.map((value) => {
    const c = value / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Contrast of two six-digit hex colours. */
export function getContrastRatio(a: string, b: string) {
  const x = luminance(channels(a))
  const y = luminance(channels(b))
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

// --secondary is the lightest card under in-game descriptions.
const minimum = (luminance(channels('#2f242a')) + 0.05) * 4.5 - 0.05
const tints = new Map<string, string>()

/** Tint dark in-game colours toward white in 5% steps, retaining the hue. */
function readable(color: string) {
  if (!/^#[\da-f]{6}$/i.test(color)) return color
  const cached = tints.get(color)
  if (cached) return cached
  const rgb = channels(color)
  let tinted = rgb
  for (let tint = 0.05; luminance(tinted) < minimum; tint += 0.05)
    tinted = rgb.map((c) => Math.floor(c + (255 - c) * tint))
  const result = tinted === rgb ? color : `rgb(${tinted.join(', ')})`
  tints.set(color, result)
  return result
}

export function ColorText({ color, style, ...props }: ComponentProps<'span'>) {
  return (
    <span
      data-color-text=""
      style={color ? { ...style, color: readable(color) } : style}
      {...props}
    />
  )
}
