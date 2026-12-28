import { ChevronDownIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/** A choice between numbered `option`s in a sheet's field */
export function SheetSelect({
  label,
  disabled,
  value,
  onChange,
  children,
}: {
  label: string
  disabled?: boolean
  value: number
  onChange: (value: number) => void
  children: ReactNode
}) {
  return (
    <span className="relative inline-flex max-w-full items-center">
      <select
        aria-label={label}
        disabled={disabled}
        value={value}
        onChange={({ target }) => onChange(Number(target.value))}
        className="h-9 w-full min-w-0 appearance-none rounded-md border border-input bg-transparent pr-8 pl-3 text-sm outline-none hover:border-heading focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 pointer-coarse:h-11 [&>option]:bg-popover"
      >
        {children}
      </select>
      <ChevronDownIcon className="pointer-events-none absolute right-2.5 size-4 text-muted-foreground" />
    </span>
  )
}
