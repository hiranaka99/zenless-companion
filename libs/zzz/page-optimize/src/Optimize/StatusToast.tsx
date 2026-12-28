import { type ReactNode, useEffect, useEffectEvent } from 'react'
import { createPortal } from 'react-dom'

/** Says for a few seconds that something was done. */
export function StatusToast({
  children,
  onDone,
}: {
  children: ReactNode
  onDone: () => void
}) {
  const done = useEffectEvent(onDone)
  useEffect(() => {
    const timer = setTimeout(done, 6000)
    return () => clearTimeout(timer)
  }, [])
  return createPortal(
    <div
      role="status"
      className="fixed bottom-6 left-1/2 z-50 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 animate-in rounded-lg border bg-popover px-4 py-3 text-popover-foreground shadow-lg duration-200 fade-in-0 slide-in-from-bottom-2 [overflow-wrap:anywhere] motion-reduce:animate-none"
    >
      {children}
    </div>,
    document.body
  )
}
