import { ChevronDownIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export function HelpDetails({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <details className="group/help max-w-[75ch] text-muted-foreground text-sm">
      <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 rounded-sm outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 md:min-h-8 [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDownIcon
          aria-hidden
          className="size-4 transition-transform group-open/help:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <div className="space-y-2 pt-1">{children}</div>
    </details>
  )
}
