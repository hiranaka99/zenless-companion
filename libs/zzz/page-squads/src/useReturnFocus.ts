import { type RefObject, useState } from 'react'

/**
 * For `onCloseAutoFocus` of a dialog without a trigger, which would lose the
 * focus. Pass `opener` if what had the focus closes as the dialog opens.
 */
export function useReturnFocus(opener?: RefObject<HTMLElement | null>) {
  const [focused] = useState(() => document.activeElement)
  return (event: Event) => {
    event.preventDefault()
    const target = opener?.current ?? focused
    if (target instanceof HTMLElement) target.focus()
  }
}
