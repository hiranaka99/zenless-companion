import { GearDialog } from '@zenless-companion/zzz/ui/components'
import type { ReactNode } from 'react'

/** A wide dialog with a list of gear. */
export function DiscListModal({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  return (
    <GearDialog
      title={title}
      onClose={onClose}
      className="sm:max-w-[min(80rem,calc(100%-4rem))]"
    >
      {children}
    </GearDialog>
  )
}
