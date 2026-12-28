import { handleMultiSelect, toggleArr } from '@zenless-companion/common/util'
import { Switch } from '@zenless-companion/zzz/kit/switch'
import {
  ToggleGroup,
  ToggleGroupItem,
} from '@zenless-companion/zzz/kit/toggle-group'
import { cn } from 'cn'
import { type ReactNode, type Ref, useId } from 'react'

export type FilterTogglesProps<Key extends string | number> = {
  label: string
  keys: readonly Key[]
  value: readonly Key[]
  onChange: (value: Key[]) => void
  children: (key: Key) => ReactNode
  /** Follows what is on the button. */
  totals?: Record<Key, ReactNode>
  /** The filter is off without a value, and not with all of them. */
  offWhenEmpty?: boolean
  /** For a button that only shows an icon. */
  itemLabel?: (key: Key) => string
  itemTitle?: (key: Key) => string
  /** A first button that turns the filter off. */
  all?: { label: string; text: string; ref?: Ref<HTMLButtonElement> }
  className?: string
  itemClassName?: string
}

/** Buttons that each keep one kind of gear in the results. */
export function FilterToggles<Key extends string | number>({
  label,
  keys,
  value,
  onChange,
  children,
  totals,
  offWhenEmpty = false,
  itemLabel,
  itemTitle,
  all,
  className,
  itemClassName,
}: FilterTogglesProps<Key>) {
  const off = !offWhenEmpty && value.length === keys.length
  const item = cn(
    'h-9 min-w-9 gap-1.5 rounded-md border border-border px-2.5 text-muted-foreground tabular-nums hover:bg-accent hover:text-heading pointer-coarse:h-11 pointer-coarse:min-w-11',
    itemClassName
  )
  const pressed = 'data-[state=on]:border-primary data-[state=on]:text-heading'
  const unfiltered =
    'data-[state=on]:bg-transparent data-[state=on]:text-foreground data-[state=on]:hover:bg-accent'
  const toggle = (key: Key) =>
    offWhenEmpty
      ? toggleArr([...value], key)
      : handleMultiSelect([...keys])([...value], key)
  return (
    <ToggleGroup
      type="multiple"
      role="group"
      aria-label={label}
      spacing={1}
      value={[...(all && off ? ['all'] : []), ...value.map(String)]}
      className={cn('max-w-full flex-wrap', className)}
    >
      {all && (
        <ToggleGroupItem
          ref={all.ref}
          value="all"
          aria-label={all.label}
          onClick={() => onChange([...keys])}
          className={cn(item, pressed)}
        >
          {all.text}
        </ToggleGroupItem>
      )}
      {keys.map((key) => (
        <ToggleGroupItem
          key={key}
          value={String(key)}
          aria-label={itemLabel?.(key)}
          title={itemTitle?.(key)}
          onClick={() => onChange(toggle(key))}
          className={cn(item, off ? unfiltered : pressed)}
        >
          {children(key)}
          {totals && (
            <>
              {' '}
              <span className="font-normal text-muted-foreground">
                {totals[key]}
              </span>
            </>
          )}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/** One filter in a panel, with its name above it. */
export function FilterField({
  label,
  children,
}: {
  label: ReactNode
  children: ReactNode
}) {
  return (
    <div className="flex flex-col items-start gap-2">
      <div aria-hidden className="text-muted-foreground text-sm">
        {label}
      </div>
      {children}
    </div>
  )
}

/** Shows or hides one part of the gear. */
export function FilterSwitch({
  checked,
  onChange,
  total,
  children,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  total: ReactNode
  children: ReactNode
}) {
  const id = useId()
  return (
    <div className="flex min-h-9 w-full items-center gap-3 pointer-coarse:min-h-11">
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
      <label htmlFor={id} className="flex-1 cursor-pointer py-1">
        {children}{' '}
        <span className="text-muted-foreground tabular-nums">{total}</span>
      </label>
    </div>
  )
}
