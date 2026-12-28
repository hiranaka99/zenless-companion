import { type RefObject, useRef } from 'react'

/**
 * Focuses one element of a dialog when it opens, and what opened it when it
 * closes. Radix only does the latter for a trigger inside of its `Dialog`.
 */
export function useDialogFocus(first: RefObject<HTMLElement | null>) {
  const opener = useRef<Element>(null)
  return {
    onOpenAutoFocus(event: Event) {
      event.preventDefault()
      opener.current = document.activeElement
      first.current?.focus()
    },
    onCloseAutoFocus(event: Event) {
      event.preventDefault()
      if (opener.current instanceof HTMLElement && opener.current.isConnected)
        opener.current.focus()
    },
  }
}
