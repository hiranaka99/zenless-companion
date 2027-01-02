import { OptimizeLink } from '@zenless-companion/zzz/ui/character'
import { cn } from 'cn'
import type { ComponentProps } from 'react'

/** Opens the Optimize page of another Agent in the squad, from a line of text. */
export function MemberLink({
  className,
  ...props
}: Omit<ComponentProps<typeof OptimizeLink>, 'variant'>) {
  return (
    <OptimizeLink
      {...props}
      variant="link"
      className={cn(
        'h-auto min-h-11 whitespace-normal px-0 text-left md:h-auto',
        className
      )}
    />
  )
}
