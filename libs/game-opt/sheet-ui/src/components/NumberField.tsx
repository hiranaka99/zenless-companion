import { cn } from 'cn'
import { type ComponentProps, type ReactNode, useState } from 'react'

/** A number that is saved on Enter or on leaving the field. */
export function NumberField({
  value,
  onChange,
  float = false,
  min,
  max,
  start,
  end,
  className,
  inputClassName,
  onKeyDown,
  ...props
}: Omit<
  ComponentProps<'input'>,
  'value' | 'onChange' | 'onBlur' | 'min' | 'max' | 'type'
> & {
  value: number
  onChange: (value: number) => void
  float?: boolean
  min?: number
  max?: number
  /** Inside the field, before and after the number */
  start?: ReactNode
  end?: ReactNode
  inputClassName?: string
}) {
  const [draft, setDraft] = useState(String(value))
  const [previous, setPrevious] = useState(value)
  if (!Object.is(previous, value)) {
    setPrevious(value)
    setDraft(String(value))
  }

  function commit() {
    if (draft === String(value)) return
    const typed = float
      ? Number.parseFloat(draft.replace(',', '.'))
      : Number.parseInt(draft)
    const next = Math.min(
      Math.max(
        Number.isNaN(typed) ? 0 : typed,
        min ?? Number.NEGATIVE_INFINITY
      ),
      max ?? Number.POSITIVE_INFINITY
    )
    setDraft(String(next))
    if (next !== value) onChange(next)
  }

  return (
    <div
      className={cn(
        'flex h-9 min-w-0 items-center rounded-md border border-input text-sm focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/50 has-[input:disabled]:opacity-50 pointer-coarse:h-11',
        className
      )}
    >
      {start}
      <input
        inputMode={float ? 'decimal' : 'numeric'}
        min={min}
        max={max}
        {...props}
        className={cn(
          'h-full w-full min-w-0 bg-transparent px-2.5 tabular-nums outline-none',
          inputClassName
        )}
        value={draft}
        onChange={({ target }) => {
          if (!(float ? /[^0-9.,-]/ : /[^0-9-]/).test(target.value))
            setDraft(target.value)
        }}
        onFocus={({ target }) => target.select()}
        onBlur={commit}
        onKeyDown={(event) => {
          onKeyDown?.(event)
          if (event.key === 'Enter') commit()
        }}
      />
      {end}
    </div>
  )
}
