import type { Theme } from '@mui/material'
import { styled, ToggleButton, ToggleButtonGroup } from '@mui/material'

export type { ToggleButtonGroupProps as SolidToggleButtonGroupProps } from '@mui/material'

// Selected looks like the current page in the header. Hovering it is dark
// again, for the buttons that turn their text white then.
function toggleStyles({ palette }: Theme) {
  const { contentNormal, contentLight, brand500, neutral900, text } = palette
  return {
    '&': { backgroundColor: contentNormal.main, color: text.secondary },
    '&:hover': { backgroundColor: contentLight.main },
    '&.Mui-selected': {
      backgroundColor: text.primary,
      color: neutral900.main,
    },
    '&.Mui-selected:hover': {
      backgroundColor: brand500.main,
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
})<{ selectedColor?: 'primary' | 'success' }>(({ theme }) =>
  toggleStyles(theme)
)
