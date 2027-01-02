import { cn } from 'cn'
import { CheckIcon, ChevronDownIcon } from 'lucide-react'
import {
  type ComponentProps,
  type FocusEvent,
  type ReactNode,
  useRef,
  useState,
} from 'react'
import { Button } from './button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './dropdown-menu'

export type MenuChoice<Value extends string | number> = {
  value: Value
  label: ReactNode
}

/** A button that names the current choice and opens a menu with the others. */
export function MenuButton<Value extends string | number>({
  choices,
  value,
  onSelect,
  children,
  icon,
  className,
  wrapLabel = false,
  ...props
}: Omit<ComponentProps<typeof Button>, 'value' | 'onSelect'> & {
  choices: readonly MenuChoice<Value>[]
  /** The current choice, which can't be picked again. */
  value: Value | undefined
  onSelect: (value: Value) => void
  icon?: ReactNode
  /** Shows a long choice on several lines instead of cutting it off. */
  wrapLabel?: boolean
}) {
  const [open, setOpen] = useState(false)
  const entered = useRef(false)

  // The keyboard starts next to the current choice.
  function enter(event: FocusEvent<HTMLDivElement>) {
    if (entered.current || event.target !== event.currentTarget) return
    entered.current = true
    const menu = event.currentTarget
    const items = [...menu.querySelectorAll<HTMLElement>('[role=menuitem]')]
    const current = items.findIndex((item) => item.ariaCurrent === 'true')
    const next = items[current + 1] ?? items[current - 1]
    queueMicrotask(() => next?.focus())
    // Only once the menu is placed does it have a height to scroll in.
    requestAnimationFrame(() => {
      next?.scrollIntoView({ block: 'nearest' })
      items[current]?.scrollIntoView({ block: 'nearest' })
    })
  }

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(open) => {
        entered.current = false
        setOpen(open)
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          className={cn(
            'max-w-full justify-between pointer-coarse:h-11',
            wrapLabel &&
              'h-auto min-h-9 whitespace-normal text-left pointer-coarse:h-auto pointer-coarse:min-h-11',
            className
          )}
          {...props}
          // Radix opens on press, which on a phone is also how a scroll starts.
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => {
            entered.current = false
            setOpen(true)
          }}
        >
          {icon}
          {children && (
            <span className={cn('mr-auto min-w-0', !wrapLabel && 'truncate')}>
              {children}
            </span>
          )}
          <ChevronDownIcon className="opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        onFocus={enter}
        className="z-[1500] max-h-[min(24rem,var(--radix-dropdown-menu-content-available-height))] min-w-(--radix-dropdown-menu-trigger-width) max-w-[calc(100vw-2rem)]"
      >
        {choices.map((choice) => {
          const current = choice.value === value
          return (
            <DropdownMenuItem
              key={choice.value}
              disabled={current}
              aria-current={current || undefined}
              onSelect={() => onSelect(choice.value)}
              className="min-h-9 justify-between gap-4 data-[disabled]:text-heading data-[disabled]:opacity-100 pointer-coarse:min-h-11"
            >
              {choice.label}
              {current && <CheckIcon />}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
