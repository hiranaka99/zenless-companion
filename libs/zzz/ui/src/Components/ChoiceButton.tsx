import { Button } from '@zenless-companion/zzz/kit/button'
import { cn } from 'cn'
import type { ComponentProps } from 'react'

/** One of a few choices that are all in view. */
export function ChoiceButton({
  pressed,
  className,
  ...props
}: ComponentProps<typeof Button> & { pressed: boolean }) {
  return (
    <Button
      variant="outline"
      aria-pressed={pressed}
      {...props}
      className={cn(
        'min-w-10 px-3 tabular-nums pointer-coarse:h-11 pointer-coarse:min-w-11',
        pressed
          ? 'border-primary bg-accent text-heading disabled:opacity-100 dark:border-primary dark:bg-accent'
          : 'text-muted-foreground',
        className
      )}
    />
  )
}
