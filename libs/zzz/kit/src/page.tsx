import { cn } from 'cn'
import type { ComponentProps } from 'react'

/** The name of a page. A page has one. */
export function PageHeading({ className, ...props }: ComponentProps<'h1'>) {
  return (
    <h1
      className={cn(
        'font-display text-5xl text-heading leading-none',
        className
      )}
      {...props}
    />
  )
}

/** The name of a part of a page. */
export function SectionHeading({ className, ...props }: ComponentProps<'h2'>) {
  return (
    <h2
      className={cn(
        'font-display text-3xl text-heading leading-tight',
        className
      )}
      {...props}
    />
  )
}
