import { cn } from 'cn'

/** Decorative artwork beside the enemy's name. Keep the text if the host lacks the image. */
export function EnemyPortrait({
  src,
  className,
}: {
  src?: string
  className: string
}) {
  if (!src) return null
  return (
    <img
      key={src}
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      crossOrigin="anonymous"
      referrerPolicy="no-referrer"
      className={cn(
        'shrink-0 rounded-sm bg-accent object-cover object-top',
        className
      )}
      onError={(event) => {
        event.currentTarget.hidden = true
      }}
    />
  )
}
