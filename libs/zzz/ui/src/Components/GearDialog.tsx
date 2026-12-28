import { Button } from '@zenless-companion/zzz/kit/button'
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from '@zenless-companion/zzz/kit/dialog'
import { cn } from 'cn'
import { XIcon } from 'lucide-react'
import {
  type ComponentProps,
  type ReactNode,
  type RefObject,
  useRef,
} from 'react'
import { useTranslation } from 'react-i18next'
import { closeListFirst } from './closeListFirst'
import { ReturnFocus } from './ReturnFocus'

/**
 * A dialog for one task. Its head and foot stay in view, and it gives the
 * focus back to what had it, without scrolling the page.
 */
export function GearDialog({
  title,
  description,
  toolbar,
  footer,
  onClose,
  closeLabel,
  closeDisabled,
  children,
  className,
  bodyClassName,
  initialFocus,
  ...props
}: Omit<ComponentProps<typeof DialogContent>, 'title'> & {
  title: ReactNode
  description?: ReactNode
  /** Stays in view below the title. */
  toolbar?: ReactNode
  footer?: ReactNode
  onClose: () => void
  closeLabel?: string
  closeDisabled?: boolean
  bodyClassName?: string
  /** The field to type in first. Its text gets selected. */
  initialFocus?: RefObject<HTMLInputElement | null>
}) {
  const { t } = useTranslation('ui')
  const content = useRef<HTMLDivElement>(null)
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !closeDisabled) onClose()
      }}
    >
      <DialogContent
        ref={content}
        showCloseButton={false}
        aria-describedby={undefined}
        onOpenAutoFocus={(event) => {
          // The first control is the close button. Start above it.
          event.preventDefault()
          const target = initialFocus?.current ?? content.current
          target?.focus({ preventScroll: true })
          initialFocus?.current?.select()
        }}
        onEscapeKeyDown={closeListFirst}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onInteractOutside={(event) => {
          if ((event.target as Element).closest('[data-gear-toast]'))
            event.preventDefault()
        }}
        {...props}
        className={cn(
          'flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden rounded-xl bg-popover p-0 max-sm:h-dvh max-sm:max-h-none max-sm:max-w-none max-sm:rounded-none max-sm:border-0 sm:max-w-3xl',
          className
        )}
      >
        <ReturnFocus />
        <div className="flex shrink-0 items-start gap-2 border-b py-2 pr-2 pl-4 sm:pl-6">
          <div className="min-w-0 flex-1 py-1.5">
            <DialogTitle className="text-heading leading-6">
              {title}
            </DialogTitle>
            {description}
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label={closeLabel ?? t('close')}
            disabled={closeDisabled}
            onClick={onClose}
            className="pointer-coarse:size-11"
          >
            <XIcon />
          </Button>
        </div>
        {toolbar && (
          <div className="shrink-0 border-b px-4 py-2 sm:px-6">{toolbar}</div>
        )}
        <div
          className={cn(
            'min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6',
            bodyClassName
          )}
        >
          {children}
        </div>
        {footer && (
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-t px-4 py-3 sm:px-6">
            {footer}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
