import type { ComponentProps } from 'react'

/** Keep the icon's line height at 1em even when the image is larger. */
export function ImgIcon({
  size = 1,
  style,
  ...image
}: ComponentProps<'img'> & { size?: number }) {
  const margin = `${0.5 * (1 - size)}em`
  return (
    <img
      loading="lazy"
      decoding="async"
      alt=""
      {...image}
      style={{
        display: 'inline-block',
        width: `${size}em`,
        height: `${size}em`,
        marginTop: margin,
        marginBottom: margin,
        verticalAlign: 'text-bottom',
        ...style,
      }}
    />
  )
}
