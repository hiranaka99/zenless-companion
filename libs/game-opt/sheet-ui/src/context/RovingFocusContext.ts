import {
  createContext,
  useCallback,
  useContext,
  useSyncExternalStore,
} from 'react'

/** Lets a list of help buttons share one tab stop. Arrow keys move between them. */
export class RovingFocus {
  private active: string | undefined
  private listeners = new Map<string, () => void>()

  get = () => this.active
  subscribe(id: string, listener: () => void) {
    this.listeners.set(id, listener)
    if (!this.active) this.activate(id)
    return () => {
      this.listeners.delete(id)
      if (this.active === id) this.activate(this.listeners.keys().next().value)
    }
  }
  activate = (id: string | undefined) => {
    if (id === this.active) return
    const previous = this.active
    this.active = id
    // Only these two tab indices can change, even as a whole list unmounts.
    if (previous) this.listeners.get(previous)?.()
    if (id) this.listeners.get(id)?.()
  }
}

export const RovingFocusContext = createContext<RovingFocus | null>(null)

const noop = () => {}

/** Props for a button in the list, or a plain tab stop outside of one. */
export function useRovingFocus(id: string | undefined) {
  const focus = useContext(RovingFocusContext)
  const active = useSyncExternalStore(
    useCallback(
      (notify) => (focus && id ? focus.subscribe(id, notify) : noop),
      [focus, id]
    ),
    () => !focus || focus.get() === id
  )
  return {
    tabIndex: active ? 0 : -1,
    'data-roving-focus': focus ? '' : undefined,
    activate: () => focus?.activate(id),
  }
}

/** Handles the arrow keys on the element that holds the buttons. */
export function moveRovingFocus(event: React.KeyboardEvent<HTMLElement>) {
  if (!(event.target as HTMLElement).matches('[data-roving-focus]')) return
  const step = { ArrowDown: 1, ArrowUp: -1, Home: 'first', End: 'last' }[
    event.key
  ]
  if (step === undefined) return
  event.preventDefault()
  const all = [
    ...event.currentTarget.querySelectorAll<HTMLElement>('[data-roving-focus]'),
  ]
  const index = all.indexOf(event.target as HTMLElement)
  const next =
    step === 'first'
      ? all[0]
      : step === 'last'
        ? all[all.length - 1]
        : all[index + (step as number)]
  next?.focus()
}
