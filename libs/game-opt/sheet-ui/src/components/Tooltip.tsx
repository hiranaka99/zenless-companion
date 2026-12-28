import { Portal } from 'radix-ui'
import { Popper } from 'radix-ui/internal'
import { type ReactNode, type RefObject, useEffect } from 'react'

/**
 * A tooltip that is open for as long as it is rendered, so that idle rows carry
 * nothing for theirs. Inside its anchor in React, it stays open while pointed at.
 */
export function Tooltip({
  id,
  anchor,
  onClose,
  children,
}: {
  id?: string
  anchor: RefObject<HTMLElement | null>
  onClose: () => void
  children: ReactNode
}) {
  useEffect(() => {
    const onKeyDown = ({ key }: KeyboardEvent) => key === 'Escape' && onClose()
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])
  return (
    <Popper.Root>
      <Popper.Anchor virtualRef={anchor as RefObject<HTMLElement>} />
      <Portal.Root asChild>
        <Popper.Content
          id={id}
          role="tooltip"
          collisionPadding={8}
          // The padding bridges the gap to the anchor for the pointer.
          className="z-[1500] py-1.5"
        >
          <div className="fade-in-0 max-w-[min(32rem,calc(100vw-1rem))] animate-in rounded-md border bg-popover px-3 py-2 text-left font-normal text-popover-foreground text-sm shadow-lg duration-150 [overflow-wrap:anywhere]">
            {children}
          </div>
        </Popper.Content>
      </Portal.Root>
    </Popper.Root>
  )
}
