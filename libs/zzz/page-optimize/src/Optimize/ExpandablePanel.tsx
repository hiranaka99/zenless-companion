import { Button } from '@zenless-companion/zzz/kit/button'
import { cn } from 'cn'
import { ChevronDownIcon } from 'lucide-react'
import { type ReactNode, type RefObject, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { OptTargetHandle } from '../OptTargetRow'

/** A section that starts closed. Its content only exists while it is open. */
export function ExpandablePanel({
  title,
  summary,
  children,
}: {
  title: string
  /** What it is good for, while it is closed. */
  summary: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const titleId = useId()
  const contentId = useId()
  return (
    <section aria-labelledby={titleId} className="border-t">
      <h2>
        <button
          type="button"
          id={titleId}
          aria-expanded={open}
          aria-controls={open ? contentId : undefined}
          onClick={() => setOpen(!open)}
          className="flex min-h-14 w-full items-center gap-3 rounded-sm text-left font-display text-3xl text-heading leading-tight outline-none transition-colors hover:bg-accent/40 focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          {title}
          <ChevronDownIcon
            aria-hidden
            className={cn(
              'ml-auto size-5 text-muted-foreground transition-transform',
              open && 'rotate-180'
            )}
          />
        </button>
      </h2>
      <p className="max-w-[75ch] pb-3 text-muted-foreground">{summary}</p>
      {open && (
        <div id={contentId} className="flex flex-col gap-3 pb-6">
          {children}
        </div>
      )}
    </section>
  )
}

/** Says what a panel can't work without, and leads there. */
export function MissingInput({
  message,
  action,
  onClick,
}: {
  message: string
  action: string
  onClick: () => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p>{message}</p>
      <Button variant="outline" onClick={onClick} className="h-11 md:h-9">
        {action}
      </Button>
    </div>
  )
}

/** Says that a panel has no target to work with, and opens the choice of one. */
export function MissingTarget({
  message,
  targetRef,
}: {
  message: string
  targetRef: RefObject<OptTargetHandle | null>
}) {
  const { t } = useTranslation('upgrades')
  return (
    <MissingInput
      message={message}
      action={t('chooseTarget')}
      onClick={() => {
        targetRef.current?.focus()
        targetRef.current?.click()
      }}
    />
  )
}
