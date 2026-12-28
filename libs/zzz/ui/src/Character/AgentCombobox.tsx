import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from '@zenless-companion/zzz/kit/popover'
import { cn } from 'cn'
import { CheckIcon, ChevronDownIcon } from 'lucide-react'
import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useId,
  useRef,
  useState,
} from 'react'

export type ComboboxOption<Key extends string> = {
  key: Key
  label: string
  alternateNames?: string[]
}

function matching<Key extends string>(
  options: readonly ComboboxOption<Key>[],
  query: string
) {
  const wanted = query.toLowerCase()
  return options.filter(({ label, alternateNames = [] }) =>
    [label, ...alternateNames].some((name) =>
      name.toLowerCase().includes(wanted)
    )
  )
}

/** Keeps a list that is open in a dialog scrollable. */
const ownScroll = {
  onWheel: (event: { stopPropagation: () => void }) => event.stopPropagation(),
  onTouchMove: (event: { stopPropagation: () => void }) =>
    event.stopPropagation(),
}

/** A field to search and pick Agents, with one value or with `chips`. */
export function AgentCombobox<Key extends string>({
  options,
  picked,
  onPick,
  toImg,
  detail,
  chips,
  onRemoveLast,
  autoFocus,
  defaultOpen = false,
  onBlur,
  disabled,
  className,
  style,
  'aria-label': ariaLabel,
}: {
  options: readonly ComboboxOption<Key>[]
  picked: readonly Key[]
  onPick: (key: Key) => void
  toImg: (key: Key) => ReactNode
  /** Follows the name of an option. */
  detail?: (key: Key) => ReactNode
  /** The picked options of a field that takes several, which stays open. */
  chips?: ReactNode
  onRemoveLast?: () => void
  autoFocus?: boolean
  defaultOpen?: boolean
  onBlur?: () => void
  disabled?: boolean
  className?: string
  style?: CSSProperties
  'aria-label'?: string
}) {
  const multiple = chips !== undefined
  const id = useId()
  const fieldRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(defaultOpen && !disabled)
  const [query, setQuery] = useState<string>()
  const value = multiple
    ? undefined
    : options.find(({ key }) => key === picked[0])
  const shown = matching(options, query ?? '')
  const start = shown.findIndex(({ key }) => key === value?.key)
  const [moved, setMoved] = useState<number>()
  const active = Math.min(moved ?? Math.max(start, 0), shown.length - 1)
  const optionId = (index: number) => `${id}-${index}`

  function show() {
    if (disabled || open) return
    setMoved(undefined)
    setOpen(true)
  }
  function hide() {
    setOpen(false)
    setQuery(undefined)
    setMoved(undefined)
  }
  function pick(key: Key) {
    if (multiple) setQuery(undefined)
    else hide()
    onPick(key)
  }
  function move(index: number) {
    const next = (index + shown.length) % shown.length
    setMoved(next)
    document.getElementById(optionId(next))?.scrollIntoView?.({
      block: 'nearest',
    })
  }
  function onKeyDown(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Backspace' && !query) return onRemoveLast?.()
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) show()
      else if (shown.length) move(active + (event.key === 'ArrowDown' ? 1 : -1))
    } else if (open && event.key === 'Enter') {
      event.preventDefault()
      if (shown[active]) pick(shown[active].key)
    } else if (open && event.key === 'Escape') {
      // Only closes the list, not the dialog around the field.
      event.preventDefault()
      event.stopPropagation()
      hide()
    }
  }

  return (
    <Popover open={open} onOpenChange={(open) => !open && hide()}>
      <PopoverAnchor asChild>
        {/* biome-ignore lint/a11y/noStaticElementInteractions: a press anywhere in the field reaches its input */}
        <div
          ref={fieldRef}
          style={style}
          onMouseDown={(event) => {
            if (event.button !== 0 || disabled) return
            if ((event.target as HTMLElement).closest('button')) return
            if (event.target !== inputRef.current) event.preventDefault()
            inputRef.current?.focus()
            show()
          }}
          className={cn(
            'flex min-h-10 w-full min-w-0 cursor-text flex-wrap items-center gap-1.5 rounded-md border border-input px-2.5 transition-colors focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 pointer-coarse:min-h-11',
            disabled && 'pointer-events-none opacity-50',
            className
          )}
        >
          {value && toImg(value.key)}
          {chips}
          <input
            ref={inputRef}
            role="combobox"
            aria-label={ariaLabel}
            aria-expanded={open}
            aria-controls={open ? id : undefined}
            aria-autocomplete="list"
            aria-activedescendant={
              open && shown.length ? optionId(active) : undefined
            }
            autoComplete="off"
            spellCheck={false}
            // biome-ignore lint/a11y/noAutofocus: replaces the field that had it
            autoFocus={autoFocus}
            disabled={disabled}
            value={query ?? value?.label ?? ''}
            onFocus={(event) => event.target.select()}
            onBlur={() => {
              hide()
              onBlur?.()
            }}
            onChange={(event) => {
              setQuery(event.target.value)
              setMoved(0)
              setOpen(true)
            }}
            onKeyDown={onKeyDown}
            className="h-9 min-w-16 flex-1 text-ellipsis bg-transparent outline-none"
          />
          <ChevronDownIcon aria-hidden className="size-4 shrink-0 opacity-60" />
        </div>
      </PopoverAnchor>
      <PopoverContent
        align="start"
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onInteractOutside={(event) => {
          if (fieldRef.current?.contains(event.target as Node))
            event.preventDefault()
        }}
        {...ownScroll}
        // Above what is left of the MUI dialogs.
        className="z-[1500] max-h-[min(22rem,var(--radix-popover-content-available-height))] w-(--radix-popover-trigger-width) min-w-[min(18.75rem,calc(100vw-1.5rem))] overflow-y-auto p-1"
      >
        <div
          id={id}
          role="listbox"
          aria-label={ariaLabel}
          aria-multiselectable={multiple || undefined}
        >
          {shown.map(({ key, label }, index) => {
            const selected = picked.includes(key)
            return (
              // biome-ignore lint/a11y/useKeyWithClickEvents: the field has the keys
              <div
                key={key}
                id={optionId(index)}
                role="option"
                tabIndex={-1}
                aria-selected={selected}
                data-active={index === active || undefined}
                onMouseDown={(event) => event.preventDefault()}
                onMouseMove={() => index !== active && setMoved(index)}
                onClick={() => pick(key)}
                className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-sm px-2 py-1 text-[0.9375rem] data-active:bg-accent pointer-coarse:min-h-11"
              >
                {toImg(key)}
                <span className="min-w-0 flex-1">
                  <span className={selected ? 'font-semibold' : undefined}>
                    {label}
                  </span>{' '}
                  {detail?.(key)}
                </span>
                {selected && <CheckIcon className="size-4 shrink-0" />}
              </div>
            )
          })}
        </div>
      </PopoverContent>
    </Popover>
  )
}
