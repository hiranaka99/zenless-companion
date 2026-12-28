import { characterSelections } from '@zenless-companion/zzz/assets/characters'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { cn } from 'cn'

/** An Agent in a list. Without a `name`, text next to it has to say who it is. */
export function AgentPortrait({
  agent,
  name = '',
  className,
}: {
  agent: CharacterKey
  name?: string
  className?: string
}) {
  return (
    <span
      className={cn(
        'block aspect-square shrink-0 overflow-hidden rounded-sm bg-accent',
        className
      )}
    >
      {/* The art is slanted. Its corners are outside. */}
      <img
        src={characterSelections[agent]}
        alt={name}
        title={name || undefined}
        loading="lazy"
        decoding="async"
        className="h-full w-full scale-140 object-cover"
      />
    </span>
  )
}
