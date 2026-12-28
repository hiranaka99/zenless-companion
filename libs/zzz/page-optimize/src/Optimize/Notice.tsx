import { Alert, AlertDescription } from '@zenless-companion/zzz/kit/alert'
import { cn } from 'cn'
import { TriangleAlertIcon } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'

/** Something about the search or its results that the player should know. */
export function Notice({
  action,
  className,
  children,
  ...props
}: ComponentProps<typeof Alert> & { action?: ReactNode }) {
  return (
    <Alert className={cn('border-0', className)} {...props}>
      <TriangleAlertIcon aria-hidden className="text-destructive!" />
      <AlertDescription className="justify-items-stretch gap-2 text-[0.9375rem] text-foreground">
        <div className="min-w-0 [overflow-wrap:anywhere]">{children}</div>
        {action && <div className="flex flex-wrap gap-2">{action}</div>}
      </AlertDescription>
    </Alert>
  )
}
