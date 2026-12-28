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

/** A message in place, with an icon for how serious it is. */
export function GearAlert({
  tone,
  action,
  className,
  children,
  ...props
}: ComponentProps<'div'> & { tone: keyof typeof tones; action?: ReactNode }) {
  const [Icon, color] = tones[tone]
  return (
    <div
      role="alert"
      {...props}
      className={cn(
        'flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border bg-card px-3 py-2.5 text-[0.9375rem] text-card-foreground',
        className
      )}
    >
      <div className="flex min-w-0 flex-1 basis-52 gap-2.5">
        <Icon aria-hidden className={cn('mt-0.5 size-5 shrink-0', color)} />
        <div className="min-w-0 flex-1">{children}</div>
      </div>
      {action}
    </div>
  )
}
