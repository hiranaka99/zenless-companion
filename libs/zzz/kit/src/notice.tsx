import { cn } from 'cn'
import {
  CircleAlertIcon,
  CircleCheckIcon,
  InfoIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'

const tones = {
  info: [InfoIcon, 'text-muted-foreground'],
  success: [CircleCheckIcon, 'text-positive'],
  warning: [TriangleAlertIcon, 'text-rank-s'],
  error: [CircleAlertIcon, 'text-destructive'],
} as const

/** One message with its actions. The icon says how serious it is. */
export function Notice({
  tone = 'info',
  action,
  className,
  children,
  ...props
}: ComponentProps<'div'> & { tone?: keyof typeof tones; action?: ReactNode }) {
  const [Icon, color] = tones[tone]
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg border bg-card px-4 py-3 text-[0.9375rem] text-card-foreground',
        className
      )}
      {...props}
    >
      <div className="flex min-w-0 flex-1 basis-60 gap-3">
        <Icon className={cn('mt-0.5 size-5 shrink-0', color)} aria-hidden />
        <div className="min-w-0 max-w-[75ch] flex-1">{children}</div>
      </div>
      {action && <div className="flex flex-wrap gap-2">{action}</div>}
    </div>
  )
}
