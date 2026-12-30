import { cn } from 'cn'
import type { CSSProperties } from 'react'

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
 * An Agent standing on the page. A name stands behind them in their colour. It is
 * decoration, so the page has to say it as text as well.
 */
export function AgentFigure({
  src,
  fetchPriority,
  name,
  attribute,
  className,
}: {
  src: string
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
      <img
        src={src}
        fetchPriority={fetchPriority}
        alt=""
        decoding="async"
        className="absolute inset-0 h-full w-full object-contain object-bottom brightness-90 saturate-[.92]"
      />
    </div>
  )
}
