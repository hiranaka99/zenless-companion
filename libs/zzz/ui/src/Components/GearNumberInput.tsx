import { clamp } from '@zenless-companion/common/util'
import { Input } from '@zenless-companion/zzz/kit/input'
import { cn } from 'cn'
import { type ComponentProps, useState } from 'react'

/** A whole number that is saved when the player leaves the field. */
export function GearNumberInput({
  value,
  onChange,
  min,
  max,
  className,
  ...props
}: Omit<
  ComponentProps<typeof Input>,
  'value' | 'onChange' | 'min' | 'max' | 'type'
> & {
  value: number
  onChange: (value: number) => void
  min: number
  max: number
}) {
  const [draft, setDraft] = useState(String(value))
  // An effect could overwrite the first edit before the player leaves the field.
  const [previous, setPrevious] = useState(value)
  if (previous !== value) {
    setPrevious(value)
    setDraft(String(value))
  }
  function commit() {
    const next = clamp(Number.parseInt(draft) || 0, min, max)
    setDraft(String(next))
    if (next !== value) onChange(next)
  }
  return (
    <Input
      type="number"
      inputMode="numeric"
      step={1}
      {...props}
      min={min}
      max={max}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => event.key === 'Enter' && commit()}
      className={cn(
        'w-14 shrink-0 px-1 text-center text-base md:text-[0.9375rem] pointer-coarse:h-11 [&::-webkit-inner-spin-button]:appearance-none [appearance:textfield]',
        className
      )}
    />
  )
}
