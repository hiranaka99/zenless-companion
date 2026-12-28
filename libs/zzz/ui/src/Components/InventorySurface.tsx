import {
  type ComponentType,
  type ReactNode,
  useId,
  useLayoutEffect,
} from 'react'
import { LocationOptionsProvider } from '../Character/LocationAutocomplete'
import {
  enterDelay,
  TooltipSurface,
  useTooltipAnchor,
} from '../GameTooltip/GameTooltip'

// An owner looks like text until the player points at it, so a full page of
// gear isn't a page of boxes.
const ownerStyle =
  '[&_.idle-location]:h-9! [&_.idle-location]:border-transparent! [&_.idle-location]:pl-1! [&_.idle-location]:text-sm [&_.idle-location]:hover:border-input! [&_.idle-location>svg:last-child]:opacity-50 pointer-coarse:[&_.idle-location]:h-11!'

function trigger(target: EventTarget | null) {
  return target instanceof Element
    ? target.closest<HTMLButtonElement>('button[data-inventory-tooltip]')
    : null
}

// One timer and one floating surface per grid, including duplicate review.
// Only the open tooltip needs to subscribe to an individual item's details.
export function InventorySurface({
  tooltip: Content,
  children,
}: {
  tooltip: ComponentType<{ id: string }>
  children: ReactNode
}) {
  const id = useId()
  const {
    anchor,
    setAnchor,
    show: scheduleOpen,
    dismiss,
    cancel,
    schedule,
  } = useTooltipAnchor<HTMLButtonElement>()
  useLayoutEffect(() => {
    if (!anchor) return
    anchor.setAttribute('aria-describedby', id)
    return () => anchor.removeAttribute('aria-describedby')
  }, [anchor, id])
  function show(button: HTMLButtonElement) {
    if (button !== anchor) setAnchor(null)
    scheduleOpen(button, enterDelay)
  }
  return (
    <LocationOptionsProvider
      className={ownerStyle}
      onPointerOver={(event) => {
        const button = trigger(event.target)
        if (!button || button === trigger(event.relatedTarget)) return
        if (button.dataset['openOnClick'] && event.pointerType === 'touch')
          return
        show(button)
      }}
      onPointerOut={(event) => {
        const button = trigger(event.target)
        if (!button || button === trigger(event.relatedTarget)) return
        if (button.dataset['openOnClick'] && event.pointerType === 'touch')
          return
        if (button === anchor) schedule(dismiss, 150)
        else cancel()
      }}
      onFocus={(event) => {
        const button = trigger(event.target)
        if (button) show(button)
      }}
      onBlur={(event) => {
        if (trigger(event.target)) dismiss()
      }}
      onClick={(event) => {
        const button = trigger(event.target)
        if (!button) return
        const openOnClick = button.dataset['openOnClick']
        if (openOnClick) button.focus({ preventScroll: true })
        dismiss()
        if (anchor !== button && (openOnClick || event.detail === 0))
          setAnchor(button)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') dismiss()
      }}
    >
      {children}
      {anchor && (
        <TooltipSurface
          id={id}
          open
          placement="top"
          title={<Content id={anchor.dataset['inventoryTooltip']!} />}
          anchorEl={anchor}
          onClose={dismiss}
          onContentEnter={cancel}
        >
          <span hidden />
        </TooltipSurface>
      )}
    </LocationOptionsProvider>
  )
}
