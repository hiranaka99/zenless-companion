import { cn } from 'cn'
import { CheckIcon } from 'lucide-react'
import { useId } from 'react'

/** Radio choices for the next search and the displayed fight interval. */
export function Options({
  label,
  value,
  options,
  onChange,
  disabled,
  wrap,
}: {
  label: string
  value: number
  options: [number, string][]
  onChange: (value: number) => void
  disabled?: boolean
  wrap?: boolean
}) {
  const name = useId()
  return (
    <fieldset
      aria-label={label}
      className={cn('flex min-w-0', wrap && 'flex-wrap gap-2')}
      disabled={disabled}
    >
      {options.map(([id, text]) => (
        <label
          key={id}
          className={cn(
            'relative inline-flex min-h-11 items-center justify-center gap-1.5 border border-input px-2 font-medium text-sm outline-none transition-colors hover:bg-accent has-focus-visible:z-10 has-focus-visible:ring-[3px] has-focus-visible:ring-ring has-disabled:opacity-50 has-checked:z-1 has-checked:border-primary has-checked:bg-primary/15 has-checked:text-heading motion-reduce:transition-none md:min-h-9',
            wrap
              ? 'rounded-md px-3'
              : 'flex-1 first:rounded-l-md last:rounded-r-md not-first:-ml-px'
          )}
        >
          <input
            type="radio"
            className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-default"
            name={name}
            value={id}
            checked={value === id}
            onChange={() => onChange(id)}
          />
          {(wrap || value === id) && (
            <CheckIcon
              aria-hidden
              className={cn('size-4 text-primary', value !== id && 'invisible')}
            />
          )}
          {text}
        </label>
      ))}
    </fieldset>
  )
}
