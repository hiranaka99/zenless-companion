import { Toggle } from '@zenless-companion/zzz/kit/toggle'
import { cn } from 'cn'
import {
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'

const steps: Record<string, (index: number, count: number) => number> = {
  ArrowRight: (index, count) => (index + 1) % count,
  ArrowLeft: (index, count) => (index - 1 + count) % count,
  Home: () => 0,
  End: (_, count) => count - 1,
}

/** The choices of a filter. Tab stops here once, and arrows go through them. */
export function FilterGroup(props: ComponentProps<'div'>) {
  const group = useRef<HTMLDivElement>(null)
  const [stop, setStop] = useState(0)
  const choices = () => [
    ...group.current!.querySelectorAll<HTMLButtonElement>(
      'button:not(:disabled)'
    ),
  ]
  const indexOf = (target: EventTarget) =>
    choices().indexOf(target as HTMLButtonElement)
  // After each render, as choices come, go and get disabled.
  useLayoutEffect(() => {
    const buttons = choices()
    buttons.forEach((button, index) => {
      button.tabIndex = index === Math.min(stop, buttons.length - 1) ? 0 : -1
    })
  })
  function move(event: KeyboardEvent) {
    const buttons = choices()
    const index = indexOf(event.target)
    const step = steps[event.key]
    if (!step || index < 0) return
    event.preventDefault()
    buttons[step(index, buttons.length)].focus()
  }
  return (
    // biome-ignore lint/a11y/useSemanticElements: a set of buttons, not a form
    <div
      ref={group}
      role="group"
      onKeyDown={move}
      onFocus={(event) => setStop(indexOf(event.target))}
      {...props}
    />
  )
}

/**
 * One choice of a filter. While the filter lets everything through, its choices
 * look plain, although each of them is pressed.
 */
export function FilterToggle({
  filtering,
  className,
  ...props
}: ComponentProps<typeof Toggle> & { filtering: boolean }) {
  return (
    <Toggle
      variant="outline"
      className={cn(
        'h-11 min-w-0 gap-1.5 border-border px-2 md:h-9 pointer-coarse:h-11 [&_img]:h-[1.4em] [&_img]:w-auto',
        filtering
          ? 'text-muted-foreground data-[state=off]:[&_img]:opacity-60 data-[state=on]:border-foreground data-[state=on]:bg-accent data-[state=on]:text-heading'
          : 'data-[state=on]:bg-transparent data-[state=on]:text-foreground data-[state=on]:hover:bg-accent',
        className
      )}
      {...props}
    />
  )
}

/** The image of a choice. Its shape keeps room for it until it loads. */
export function FilterIcon({
  src,
  aspectRatio = '1',
}: {
  src: string
  aspectRatio?: string
}) {
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      style={{ aspectRatio }}
    />
  )
}

export function Tally({ children }: { children: ReactNode }) {
  return (
    <span className="text-[0.8125rem] text-muted-foreground tabular-nums">
      {children}
    </span>
  )
}
