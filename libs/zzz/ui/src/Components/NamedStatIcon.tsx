import { type StatKey, statKeyTextMap } from '@zenless-companion/zzz/consts'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@zenless-companion/zzz/kit/tooltip'
import { StatIcon } from '@zenless-companion/zzz/svgicons/stat'

/**
 * The visible name for a `NamedStatIcon`, once the nearest container
 * (`containerType: 'inline-size'`) is wide enough for it.
 */
export function WideStatName({ statKey }: { statKey: StatKey }) {
  return (
    <span
      // The icon already names the stat for screen readers
      aria-hidden
      className="hidden truncate text-sm text-muted-foreground @min-[200px]:block"
    >
      {statKeyTextMap[statKey] ?? statKey}
    </span>
  )
}

/** A stat icon that stands in for the stat's name next to a value. */
export function NamedStatIcon({ statKey }: { statKey: StatKey }) {
  const name = statKeyTextMap[statKey] ?? statKey
  return (
    <TooltipProvider>
      <Tooltip>
        {/* Names the icon for screen readers, and catches the pointer above
            the highlight that covers the row. */}
        <TooltipTrigger asChild>
          <span
            role="img"
            aria-label={name}
            className="relative z-1 inline-flex"
          >
            <StatIcon statKey={statKey} />
          </span>
        </TooltipTrigger>
        <TooltipContent>{name}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
