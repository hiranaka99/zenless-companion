import { styled } from '@mui/material'
import { CardThemed, cardPalette } from '@zenless-companion/common/ui'

export const ZCard = styled(CardThemed)(({ theme, bgt }) => ({
  border: `1px solid ${cardPalette(theme, bgt)?.light}`,
}))
