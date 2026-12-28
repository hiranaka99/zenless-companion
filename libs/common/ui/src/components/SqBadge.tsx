import type { Palette, PaletteColor } from '@mui/material'
import { styled } from '@mui/material'
import type { HTMLAttributes } from 'react'

interface ColorTextProps extends HTMLAttributes<HTMLSpanElement> {
  color?: keyof Palette
}

export const SqBadge = styled('span', {
  name: 'SqBadge',
  slot: 'Root',
})<ColorTextProps>(({ theme, color = 'primary' }) => ({
  // Brass is for actions, so a plain badge is a quiet surface
  ...(color === 'primary' || color === 'secondary'
    ? {
        backgroundColor: theme.palette.brand500?.main,
        color: theme.palette.text.primary,
      }
    : {
        backgroundColor: (theme.palette[color] as PaletteColor | undefined)
          ?.main,
        color: (theme.palette[color] as PaletteColor | undefined)?.contrastText,
      }),
  display: 'inline-block',
  padding: '.25em .4em',
  lineHeight: 1,
  textAlign: 'center',
  whiteSpace: 'nowrap',
  verticalAlign: 'baseline',
  borderRadius: '.25em',
}))
