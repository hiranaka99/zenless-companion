import { cn } from 'cn'
import type { ComponentProps } from 'react'

export function ZCard({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'overflow-hidden rounded-lg border bg-card-dark text-card-foreground',
        className
      )}
      {...props}
    />
  )
}
