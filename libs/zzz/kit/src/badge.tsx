import { cn } from 'cn'
import type * as React from 'react'

export function Badge({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot="badge"
      className={cn(
        'inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden whitespace-nowrap rounded-full border border-border px-2 py-0.5 font-medium text-foreground text-xs [&>svg]:pointer-events-none [&>svg]:size-3',
        className
      )}
      {...props}
    />
  )
}
