import { Button } from '@zenless-companion/zzz/kit/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@zenless-companion/zzz/kit/dropdown-menu'
import { cn } from 'cn'
import { ChevronDownIcon } from 'lucide-react'
import { type ComponentProps, type ReactNode, useState } from 'react'

type MenuButtonProps = Pick<
  ComponentProps<typeof Button>,
  'id' | 'className' | 'aria-label' | 'variant'
> & { title: ReactNode }

/** A button with a menu below it. */
function MenuButton({
  title,
  className,
  children,
  ...button
}: MenuButtonProps & { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    // The page stays usable, as the button can be in a panel that is no dialog.
    <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        asChild
        // Radix opens on press, which a finger that scrolls does as well.
        onPointerDown={(event) => event.preventDefault()}
        onClick={() => setOpen(!open)}
      >
        <Button
          variant="outline"
          {...button}
          className={cn('min-h-11 max-w-full lg:min-h-9', className)}
        >
          <span className="min-w-0 truncate">{title}</span>
          <ChevronDownIcon aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        {...(button.id && { 'aria-labelledby': button.id })}
        // Above the dialogs that are still MUI
        className="z-[1500] max-w-[calc(100vw-2rem)]"
      >
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const itemStyle = 'min-h-11 lg:min-h-8'

/** Chooses one of a few values. */
export function ChoiceMenu<T extends string>({
  value,
  choices,
  onChange,
  ...button
}: MenuButtonProps & {
  value: T
  choices: readonly { value: T; label: ReactNode }[]
  onChange: (value: T) => void
}) {
  return (
    <MenuButton {...button}>
      <DropdownMenuRadioGroup
        value={value}
        onValueChange={(next) => next !== value && onChange(next as T)}
      >
        {choices.map(({ value, label }) => (
          <DropdownMenuRadioItem
            key={value}
            value={value}
            className={itemStyle}
          >
            {label}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </MenuButton>
  )
}

/** Does something with the item that is chosen, such as adding it. */
export function ActionMenu<T extends string>({
  keys,
  onSelect,
  children,
  ...button
}: MenuButtonProps & {
  keys: readonly T[]
  onSelect: (key: T) => void
  children: (key: T) => ReactNode
}) {
  return (
    <MenuButton {...button}>
      {keys.map((key) => (
        <DropdownMenuItem
          key={key}
          onSelect={() => onSelect(key)}
          className={itemStyle}
        >
          {children(key)}
        </DropdownMenuItem>
      ))}
    </MenuButton>
  )
}
