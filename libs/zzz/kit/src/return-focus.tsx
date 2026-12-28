import { useEffect } from 'react'

/**
 * Restores the focus when a dialog closes, without scrolling to gear that moved.
 * Render it before a dialog that has no trigger, which would lose the focus.
 */
export function ReturnFocus() {
  useEffect(() => {
    // This runs before the dialog takes the focus.
    const previous = document.activeElement
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true })
    }
  }, [])
  return null
}
