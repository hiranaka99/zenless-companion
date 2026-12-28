import { Input } from '@zenless-companion/zzz/kit/input'
import type { ComponentProps } from 'react'
// biome-ignore lint/style/noRestrictedImports: common/ui does not export it.
import { useNumberDraft } from '../../../../common/ui/src/components/useNumberDraft'

/** Saves its number when the player leaves it or presses Enter. */
export function NumberField({
  value,
  onChange,
  float = false,
  min,
  max,
  ...props
}: Omit<ComponentProps<typeof Input>, 'value' | 'onChange' | 'min' | 'max'> & {
  value: number
  onChange: (value: number) => void
  float?: boolean
  min?: number
  max?: number
}) {
  const { draft, setDraft, commit } = useNumberDraft(value, onChange, {
    float,
    min,
    max,
  })
  return (
    <Input
      inputMode={float ? 'decimal' : 'numeric'}
      autoComplete="off"
      value={draft}
      onChange={({ target }) => {
        if (!(float ? /[^0-9.,-]/ : /[^0-9-]/).test(target.value))
          setDraft(target.value)
      }}
      onFocus={({ target }) => target.select()}
      onBlur={commit}
      onKeyDown={({ key }) => key === 'Enter' && commit()}
      {...props}
    />
  )
}
