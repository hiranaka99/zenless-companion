import { styled } from '@mui/material'
import { CardThemed, cardPalette } from '@zenless-companion/common/ui'

export const ZCard = styled(CardThemed)(({ theme, bgt }) => ({
  border: `${theme.spacing(0.5)} solid ${cardPalette(theme, bgt)?.light}`,
}))
