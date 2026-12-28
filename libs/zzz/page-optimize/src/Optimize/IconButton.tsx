import { Button } from '@zenless-companion/zzz/kit/button'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@zenless-companion/zzz/kit/tooltip'
import { cn } from 'cn'
import type { ComponentProps } from 'react'

/** A button that only shows an icon, with its name on hover and focus. */
export function IconButton({
  label,
  className,
  ...props
}: Omit<ComponentProps<typeof Button>, 'aria-label'> & { label: string }) {
  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={label}
            className={cn('size-11 md:size-10', className)}
            {...props}
          />
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
