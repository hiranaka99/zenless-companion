import { type RefObject, useState } from 'react'

/** Restore focus when a dialog has no trigger of its own. */
export function useReturnFocus(fallback?: RefObject<HTMLElement | null>) {
  const [focused] = useState(() => document.activeElement)
  return (event: Event) => {
    event.preventDefault()
    if (
      focused instanceof HTMLElement &&
      focused.isConnected &&
      focused !== document.body
    )
      focused.focus()
    else fallback?.current?.focus()
  }
}
