import { Toggle } from '@zenless-companion/zzz/kit/toggle'
import { cn } from 'cn'
import type { ComponentProps, ReactNode } from 'react'

/**
 * One choice of a filter. While the filter lets everything through, its choices
 * look plain, although each of them is pressed.
 */
export function FilterToggle({
  filtering,
  className,
  ...props
}: ComponentProps<typeof Toggle> & { filtering: boolean }) {
  return (
    <Toggle
      variant="outline"
      className={cn(
        'h-11 min-w-0 gap-1.5 border-border px-2 md:h-9 pointer-coarse:h-11 [&_img]:h-[1.4em] [&_img]:w-auto',
        filtering
          ? 'text-muted-foreground data-[state=off]:[&_img]:opacity-60 data-[state=on]:border-foreground data-[state=on]:bg-accent data-[state=on]:text-heading'
          : 'data-[state=on]:bg-transparent data-[state=on]:text-foreground data-[state=on]:hover:bg-accent',
        className
      )}
      {...props}
    />
  )
}

export function Tally({ children }: { children: ReactNode }) {
  return (
    <span className="text-[0.8125rem] text-muted-foreground tabular-nums">
      {children}
    </span>
  )
}
