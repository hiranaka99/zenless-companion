import { Button } from '@zenless-companion/zzz/kit/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
} from '@zenless-companion/zzz/kit/dialog'
import { cn } from 'cn'
import { XIcon } from 'lucide-react'
import { type ReactNode, useLayoutEffect, useRef } from 'react'

/** A dialog that chooses something. It fills the screen of a phone. */
export function PickerDialog({
  open,
  title,
  description,
  closeLabel,
  onClose,
  onEscape = onClose,
  onExited,
  fullHeight,
  children,
}: {
  open: boolean
  title: string
  /** Shown below the title. */
  description?: string
  closeLabel: string
  onClose: () => void
  onEscape?: () => void
  /** Runs after the focus is back on what opened it. */
  onExited?: () => void
  fullHeight?: boolean
  children: ReactNode
}) {
  // The content mounts in a later commit, where a field may take the focus.
  const opener = useRef<Element>(null)
  useLayoutEffect(() => {
    if (open) opener.current = document.activeElement
  }, [open])
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        showCloseButton={false}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (opener.current instanceof HTMLElement)
            opener.current.focus({ preventScroll: true })
          onExited?.()
        }}
        onEscapeKeyDown={(event) => {
          event.preventDefault()
          if (!event.isComposing) onEscape()
        }}
        className={cn(
          'top-0 left-0 flex h-dvh max-w-none translate-0 flex-col gap-0 rounded-none border-0 p-0 sm:top-1/2 sm:left-1/2 sm:max-h-[min(48rem,calc(100dvh-4rem))] sm:max-w-xl sm:-translate-1/2 sm:rounded-lg sm:border',
          !fullHeight && 'sm:h-auto'
        )}
      >
        <div className="flex shrink-0 items-start gap-2 py-3 pr-2 pl-4 sm:pl-6">
          <div className="min-w-0 pt-1.5">
            <DialogTitle className="font-display font-normal text-3xl text-heading leading-none">
              {title}
            </DialogTitle>
            {description && (
              <p className="mt-2 text-muted-foreground text-sm">
                {description}
              </p>
            )}
          </div>
          <DialogClose asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={closeLabel}
              className="ml-auto size-11"
            >
              <XIcon />
            </Button>
          </DialogClose>
        </div>
        {children}
      </DialogContent>
    </Dialog>
  )
}

/** The part of the dialog that scrolls, unless a list in it does. */
export function PickerBody({
  className,
  children,
}: {
  className?: string
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        'min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-5 sm:px-6',
        className
      )}
    >
      {children}
    </div>
  )
}
