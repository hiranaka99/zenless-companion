import { Input } from '@zenless-companion/zzz/kit/input'
import { Label } from '@zenless-companion/zzz/kit/label'
import { cn } from 'cn'
import { type ComponentProps, useId } from 'react'
import { useDraft } from './useDraft'

/** A number that saves on Enter or when the field is left. */
export function NumberField({
  value,
  onChange,
  float = false,
  min,
  max,
  label,
  unit,
  className,
  inputClassName,
  ...props
}: {
  value: number
  onChange: (value: number) => void
  float?: boolean
  min?: number
  max?: number
  /** Shown above the field. Use `aria-label` where its row names it. */
  label?: string
  unit?: string
  inputClassName?: string
} & Omit<
  ComponentProps<typeof Input>,
  'value' | 'onChange' | 'min' | 'max' | 'id'
>) {
  const id = useId()
  const draft = useDraft(
    String(value),
    (text) => {
      const number = float
        ? Number.parseFloat(text.replace(',', '.'))
        : Number.parseInt(text)
      return String(
        Math.min(
          max ?? Number.POSITIVE_INFINITY,
          Math.max(min ?? Number.NEGATIVE_INFINITY, number || 0)
        )
      )
    },
    (text) => onChange(Number(text))
  )
  return (
    <div className={cn('min-w-0', className)}>
      {label && (
        <Label htmlFor={id} className="mb-1.5 font-normal leading-snug">
          {label}
        </Label>
      )}
      <div className="relative">
        <Input
          {...props}
          {...draft}
          id={id}
          inputMode={float ? 'decimal' : 'numeric'}
          autoComplete="off"
          onChange={(event) => {
            if (!(float ? /[^0-9.,-]/ : /[^0-9-]/).test(event.target.value))
              draft.onChange(event)
          }}
          onFocus={({ target }) => target.select()}
          className={cn(
            'h-11 text-right tabular-nums lg:h-9',
            unit && 'pr-7',
            inputClassName
          )}
        />
        {unit && (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-muted-foreground text-sm"
          >
            {unit}
          </span>
        )}
      </div>
    </div>
  )
}
