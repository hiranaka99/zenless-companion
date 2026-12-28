import type { InputProps } from '@mui/material'
import { InputBase, styled } from '@mui/material'
import { useNumberDraft } from './useNumberDraft'

export type CustomNumberInputProps = Omit<InputProps, 'onChange'> & {
  value?: number
  onChange: (newValue: number) => void
  float?: boolean
}

export const StyledInputBase = styled(InputBase)({
  border: '1px solid var(--input)',
  borderRadius: 'var(--radius)',
  '&.Mui-focused': {
    borderColor: 'var(--ring)',
  },
  '&.Mui-disabled': {
    opacity: 0.5,
  },
})

export function CustomNumberInput({
  value = 0,
  onChange,
  inputProps = {},
  float = false,
  ...props
}: CustomNumberInputProps) {
  const { min, max } = inputProps
  const { draft, setDraft, commit } = useNumberDraft(value, onChange, {
    float,
    min,
    max,
  })

  return (
    <StyledInputBase
      value={draft}
      aria-label="custom-input"
      type="number"
      inputProps={{ step: float ? 0.1 : 1, ...inputProps }}
      onChange={(event) => setDraft(event.target.value)}
      onBlurCapture={commit}
      onKeyDown={(event) => event.key === 'Enter' && commit()}
      {...props}
    />
  )
}
