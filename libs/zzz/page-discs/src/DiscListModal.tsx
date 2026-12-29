import { GearDialog } from '@zenless-companion/zzz/ui/components'
import type { ReactNode } from 'react'

/** A dialog with a list of gear, wide by default. */
export function DiscListModal({
  title,
  onClose,
  className = 'sm:max-w-[min(80rem,calc(100%-4rem))]',
  children,
}: {
  title: string
  onClose: () => void
  className?: string
  children: ReactNode
}) {
  return (
    <GearDialog title={title} onClose={onClose} className={className}>
      {children}
    </GearDialog>
  )
}
