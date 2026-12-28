import type { Theme } from '@mui/material'
import { styled, ToggleButton, ToggleButtonGroup } from '@mui/material'

export type { ToggleButtonGroupProps as SolidToggleButtonGroupProps } from '@mui/material'

function toggleStyles(
  theme: Theme,
  selectedColor: 'primary' | 'success' = 'success'
) {
  const { contentNormal, contentLight, brand500, text } = theme.palette
  return {
    '&': { backgroundColor: contentNormal.main, color: text.secondary },
    '&:hover': { backgroundColor: contentLight.main },
    '&.Mui-selected, &.Mui-selected:hover': {
      backgroundColor: brand500.main,
      boxShadow: `inset 0 0 0 1px ${theme.palette[selectedColor].main}`,
      color: text.primary,
    },
    '&.Mui-disabled': { opacity: 0.5 },
  }
}

export const SolidToggleButtonGroup = styled(ToggleButtonGroup)(
  ({ theme }) => ({
    '& .MuiToggleButtonGroup-grouped': toggleStyles(theme),
  })
)

export const SolidColoredToggleButton = styled(ToggleButton, {
  shouldForwardProp: (prop) => prop !== 'selectedColor',
})<{ selectedColor?: 'primary' | 'success' }>(({ theme, selectedColor }) =>
  toggleStyles(theme, selectedColor)
)
