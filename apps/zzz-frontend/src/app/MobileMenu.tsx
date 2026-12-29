import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@zenless-companion/zzz/kit/sheet'
import type { ReactNode, RefObject } from 'react'

export function MobileMenu({
  open,
  onOpenChange,
  trigger,
  title,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  trigger: RefObject<HTMLButtonElement | null>
  title: string
  children: ReactNode
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        aria-describedby={undefined}
        className="w-72"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          trigger.current?.focus({ preventScroll: true })
        }}
      >
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
        </SheetHeader>
        <nav className="flex flex-col gap-1 overflow-y-auto px-3">
          {children}
        </nav>
      </SheetContent>
    </Sheet>
  )
}
