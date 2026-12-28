import { cn } from 'cn'
import { XIcon } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { type ReactNode, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

/** A dialog that is open for as long as it is rendered. */
export function Modal({
  title,
  onClose,
  className,
  footer,
  children,
}: {
  title: string
  onClose: () => void
  className?: string
  footer?: ReactNode
  children: ReactNode
}) {
  const { t } = useTranslation('ui')
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        {/* Above what is left of the MUI dialogs. */}
        <Dialog.Overlay
          className="fade-in-0 fixed inset-0 z-[1500] animate-in bg-black/60 duration-150"
          onClick={(event) => {
            event.stopPropagation()
            onClose()
          }}
        />
        <Dialog.Content
          data-slot="modal"
          aria-describedby={undefined}
          className={cn(
            'fade-in-0 fixed top-1/2 left-1/2 z-[1500] flex max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 animate-in flex-col rounded-lg border bg-popover text-popover-foreground shadow-lg outline-none duration-150 sm:max-h-[calc(100dvh-4rem)]',
            className
          )}
          // React bubbles these to whatever rendered the dialog, such as a row
          // that can be clicked or another dialog that Escape closes.
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) =>
            event.key === 'Escape' && event.stopPropagation()
          }
          // The overlay closes on a full click, which then can't hit what is below.
          onPointerDownOutside={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          <div className="flex items-center gap-2 py-1 pr-1 pl-4">
            <Dialog.Title className="min-w-0 flex-1 font-semibold text-heading text-lg">
              {title}
            </Dialog.Title>
            <Dialog.Close
              aria-label={t('close')}
              className="grid size-11 shrink-0 place-items-center rounded-md text-muted-foreground outline-none hover:text-heading focus-visible:ring-2 focus-visible:ring-ring"
            >
              <XIcon className="size-5" />
            </Dialog.Close>
          </div>
          {children}
          {footer && (
            <div className="flex justify-end border-t px-4 py-2">{footer}</div>
          )}
          <ReturnFocus />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/** Radix returns focus a tick after closing, when the next key may be pressed. */
function ReturnFocus() {
  const [origin] = useState(() => document.activeElement)
  useEffect(
    () => () => {
      if (origin instanceof HTMLElement) origin.focus()
    },
    [origin]
  )
  return null
}
