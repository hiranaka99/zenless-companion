import { cn } from 'cn'
import type { ComponentProps, CSSProperties } from 'react'

export type AttributeColor =
  | 'fire'
  | 'ice'
  | 'electric'
  | 'frost'
  | 'physical'
  | 'ether'
  | 'wind'
  | 'lumiflux'

/** Light in an Agent's colour that fades out before any edge. Never a box. */
export function attributeLight(attribute: AttributeColor): CSSProperties {
  return {
    background: `radial-gradient(70% 80% at 60% 42%, color-mix(in srgb, var(--${attribute}-deep) 55%, var(--background)) 0, transparent 100%)`,
  }
}

/**
 * An Agent's full art. A `spread` above 1 draws it that many times wider than
 * its place, and what runs past the sides fades out.
 */
export function AgentArt({
  spread = 1,
  className,
  imageClassName,
  ...props
}: Omit<ComponentProps<'img'>, 'alt' | 'style'> & {
  spread?: number
  imageClassName?: string
}) {
  return (
    <div
      data-slot="agent-art"
      className={cn(
        'absolute',
        spread > 1 &&
          'overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_18%,#000_82%,transparent)]',
        className
      )}
    >
      <img
        alt=""
        decoding="async"
        {...props}
        className={cn(
          'absolute bottom-0 left-1/2 h-full max-w-none -translate-x-1/2 object-contain object-bottom brightness-90 saturate-[.92]',
          imageClassName
        )}
        style={{ width: `${spread * 100}%` }}
      />
    </div>
  )
}

/**
 * An Agent standing on the page. A name stands behind them in their colour. It is
 * decoration, so the page has to say it as text as well.
 */
export function AgentFigure({
  src,
  spread,
  fetchPriority,
  name,
  attribute,
  className,
}: {
  src: string
  spread?: number
  fetchPriority?: 'high' | 'low' | 'auto'
  name?: string
  attribute: AttributeColor
  className?: string
}) {
  return (
    <div
      aria-hidden
      className={cn('@container relative isolate h-full w-full', className)}
    >
      {name && (
        <div
          className="absolute inset-x-0 top-[4%] -z-10 text-center font-display leading-[.85]"
          style={{
            color: `var(--${attribute}-deep)`,
            // The whole name stays readable, so a long one is set smaller.
            fontSize: `min(${Math.round(285 / Math.max(name.length, 4))}cqw, 30rem)`,
            whiteSpace: 'nowrap',
          }}
        >
          {name}
        </div>
      )}
      <AgentArt
        src={src}
        spread={spread}
        fetchPriority={fetchPriority}
        className="inset-0 h-full w-full"
      />
    </div>
  )
}
