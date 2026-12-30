import { Button } from '@zenless-companion/zzz/kit/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@zenless-companion/zzz/kit/dropdown-menu'
import { cn } from 'cn'
import { CheckIcon, ChevronDownIcon } from 'lucide-react'
import { type ComponentProps, type ReactNode, useState } from 'react'

/** A button that names the current choice and opens a menu with the others. */
export function GearMenu<Value extends string | number>({
  choices,
  value,
  onSelect,
  children,
  className,
  wrapLabel = false,
  ...props
}: Omit<ComponentProps<typeof Button>, 'value' | 'onSelect'> & {
  choices: readonly { value: Value; label: ReactNode }[]
  /** The current choice, which can't be picked again. */
  value: Value | undefined
  onSelect: (value: Value) => void
  wrapLabel?: boolean
}) {
  const [open, setOpen] = useState(false)
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        asChild
        // Radix opens on press, which a finger that scrolls does as well.
        onPointerDown={(event) => event.preventDefault()}
        onClick={() => setOpen(!open)}
      >
        <Button
          variant="outline"
          {...props}
          className={cn(
            'max-w-full justify-between pointer-coarse:h-11',
            wrapLabel &&
              'h-auto min-h-9 whitespace-normal text-left pointer-coarse:h-auto pointer-coarse:min-h-11',
            className
          )}
        >
          <span className={cn('min-w-0', !wrapLabel && 'truncate')}>
            {children}
          </span>
          <ChevronDownIcon aria-hidden className="opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="max-h-[min(24rem,var(--radix-dropdown-menu-content-available-height))] min-w-(--radix-dropdown-menu-trigger-width) max-w-[calc(100vw-2rem)]"
      >
        {choices.map((choice) => {
          const current = choice.value === value
          return (
            <DropdownMenuItem
              key={choice.value}
              disabled={current}
              aria-current={current || undefined}
              onSelect={() => onSelect(choice.value)}
              className="min-h-9 justify-between gap-4 pointer-coarse:min-h-11 data-[disabled]:text-heading data-[disabled]:opacity-100"
            >
              {choice.label}
              {current && <CheckIcon aria-hidden />}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
