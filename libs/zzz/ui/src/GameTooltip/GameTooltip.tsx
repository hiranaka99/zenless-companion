import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { cn } from 'cn'
import { Portal } from 'radix-ui'
import { DismissableLayer, Popper } from 'radix-ui/internal'
import type { ReactNode, SyntheticEvent } from 'react'
import {
  Suspense,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

export const enterDelay = 350
let lastDismissed = 0

type Side = 'top' | 'right' | 'bottom' | 'left'
type Placement = Side | `${Side}-${'start' | 'end'}`

export type TooltipWrapperProps = {
  children: ReactNode
  placement?: Placement
  className?: string
}

// One timer per tooltip surface. A virtualized grid can remove its trigger
// without a pointerout, and a pending trigger may disappear before it opens.
export function useTooltipAnchor<T extends HTMLElement>() {
  const [anchor, setAnchor] = useState<T | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const cancel = useCallback(() => window.clearTimeout(timer.current), [])
  useEffect(() => cancel, [cancel])
  useLayoutEffect(() => {
    if (anchor && !anchor.isConnected) setAnchor(null)
  })
  function schedule(callback: () => void, delay: number) {
    cancel()
    timer.current = window.setTimeout(callback, delay)
  }
  function show(target: T, delay: number) {
    if (anchor === target) return cancel()
    schedule(() => {
      if (target.isConnected && !target.closest('[aria-hidden="true"]'))
        setAnchor(target)
    }, delay)
  }
  function dismiss() {
    cancel()
    setAnchor(null)
  }
  return { anchor, setAnchor, show, dismiss, cancel, schedule }
}

/**
 * Hover tooltip for in-game text (Mindscapes, skills, W-Engines, Disc sets).
 * It waits a beat before opening so sweeping the pointer across a row of
 * icons doesn't flash every tooltip, and it closes on click, so it never
 * covers the menu or modal the click opens.
 */
export function GameTooltip({
  title,
  children,
  placement = 'top',
  className,
  targetSelector,
}: TooltipWrapperProps &
  (
    | { title: ReactNode; targetSelector?: undefined }
    | { title: (target: HTMLElement) => ReactNode; targetSelector: string }
  )) {
  const id = useId()
  const {
    anchor,
    show: scheduleOpen,
    dismiss: close,
    cancel,
    schedule,
  } = useTooltipAnchor<HTMLElement>()
  const suppressed = useRef<HTMLElement | null>(null)
  // Filtering can remove a trigger without sending a pointerout.
  const targets = targetSelector ? children : null
  useEffect(() => cancel, [targets, anchor, cancel])

  // A catalog can share this timer and surface across all of its buttons.
  function trigger(event: SyntheticEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement
    if (!event.currentTarget.contains(target)) return null
    return targetSelector
      ? target.closest<HTMLElement>(targetSelector)
      : event.currentTarget
  }
  function show(target: HTMLElement | null, touch = false) {
    if (!target || suppressed.current === target) return
    const delay = Date.now() - lastDismissed < 800 ? 150 : enterDelay
    scheduleOpen(target, touch ? 700 + delay : delay)
  }
  function dismiss() {
    if (anchor) lastDismissed = Date.now()
    close()
  }
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: delegates pointer and keyboard events from the controls inside.
    <div
      className={className}
      aria-describedby={!targetSelector && anchor ? id : undefined}
      onPointerOver={(event) => {
        const target = trigger(event)
        if (
          event.relatedTarget instanceof Node &&
          target?.contains(event.relatedTarget)
        )
          return
        show(target, event.pointerType === 'touch')
      }}
      onPointerOut={(event) => {
        const target = trigger(event)
        if (
          !target ||
          (event.relatedTarget instanceof Node &&
            target.contains(event.relatedTarget))
        )
          return
        suppressed.current = null
        if (anchor)
          schedule(dismiss, event.pointerType === 'touch' ? 1500 : 150)
        else cancel()
      }}
      onFocus={(event) => {
        if (event.target.matches(':focus-visible')) show(trigger(event))
      }}
      onBlur={dismiss}
      onKeyDown={(event) => {
        // A surrounding modal can swallow Escape before it reaches the document.
        if (event.key === 'Escape') dismiss()
      }}
      onClickCapture={(event) => {
        suppressed.current = trigger(event)
        dismiss()
      }}
    >
      {children}
      {anchor && (
        <TooltipSurface
          id={id}
          anchorEl={anchor}
          placement={placement}
          title={typeof title === 'function' ? title(anchor) : title}
          onClose={dismiss}
          onContentEnter={cancel}
        />
      )}
    </div>
  )
}

export function TooltipSurface({
  id,
  title,
  anchorEl,
  placement = 'top',
  onClose,
  onContentEnter,
}: {
  id: string
  title: ReactNode
  anchorEl: HTMLElement
  placement?: Placement
  onClose: () => void
  onContentEnter: () => void
  /** Not needed. InventorySurface still passes these. */
  open?: true
  children?: ReactNode
}) {
  const anchor = useMemo(() => ({ current: anchorEl }), [anchorEl])
  const [side, align = 'center'] = placement.split('-') as [
    Side,
    ('start' | 'end')?,
  ]
  return (
    <Popper.Root>
      <Popper.Anchor virtualRef={anchor} />
      {/* A modal can open while the pointer is over the tooltip. It hides the
          portal from assistive technology. Hide it visually too. */}
      <Portal.Root className="aria-hidden:hidden">
        <DismissableLayer.Root
          asChild
          onFocusOutside={(event) => event.preventDefault()}
          onDismiss={onClose}
        >
          <Popper.Content
            id={id}
            role="tooltip"
            side={side}
            align={align}
            sideOffset={8}
            collisionPadding={8}
            className="pointer-events-auto z-70 max-h-[min(70vh,640px)] max-w-[min(400px,calc(100vw-16px))] animate-in overflow-y-auto overscroll-contain rounded-lg border bg-popover px-3.5 py-3 text-[0.9375rem] leading-normal text-popover-foreground shadow-lg fade-in-0 [scrollbar-width:thin]"
            onPointerEnter={onContentEnter}
            onPointerLeave={(event) => {
              if (
                event.relatedTarget instanceof Node &&
                anchorEl.contains(event.relatedTarget)
              )
                return
              onClose()
            }}
          >
            <Suspense fallback={<GameTooltipFallback />}>{title}</Suspense>
          </Popper.Content>
        </DismissableLayer.Root>
      </Portal.Root>
    </Popper.Root>
  )
}

function GameTooltipFallback() {
  return (
    <div className="w-70 max-w-full space-y-2">
      <Skeleton className="h-6 w-3/5" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
    </div>
  )
}

/** Title row: icon, name, and an optional level/rank marker on the right */
export function GameTooltipHeader({
  icon,
  title,
  meta,
}: {
  icon?: string
  title: ReactNode
  meta?: ReactNode
}) {
  return (
    <div className="mb-2 flex items-center gap-2.5 border-b pb-2.5">
      {icon && (
        <img
          loading="lazy"
          decoding="async"
          src={icon}
          alt=""
          className="size-8 shrink-0 object-contain"
        />
      )}
      <div className="grow text-base leading-tight font-semibold text-balance text-heading">
        {title}
      </div>
      {meta && (
        <div className="shrink-0 text-[0.8125rem] text-muted-foreground">
          {meta}
        </div>
      )}
    </div>
  )
}

/** A block of game text, optionally under its own heading */
export function GameTooltipSection({
  heading,
  children,
  inactive = false,
}: {
  heading?: ReactNode
  children: ReactNode
  /** Greys out a bonus that isn't in effect, as the game does */
  inactive?: boolean
}) {
  return (
    <div className={cn('not-first:mt-3', inactive && 'opacity-45')}>
      {heading && <div className="mb-1 font-semibold">{heading}</div>}
      <div>{children}</div>
    </div>
  )
}

/** Lore line under the effect text */
export function GameTooltipFlavor({ children }: { children: ReactNode }) {
  return (
    <div className="mt-3 border-t pt-2 text-sm text-muted-foreground italic">
      {children}
    </div>
  )
}
