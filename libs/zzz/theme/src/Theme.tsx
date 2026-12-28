import { createTheme, type PaletteColor } from '@mui/material'
import { theme as commonTheme } from '@zenless-companion/common/ui'

function color(main: string, light?: string): PaletteColor {
  return commonTheme.palette.augmentColor({
    color: { main, light, contrastText: '#fff' },
  })
}

const elementColors = {
  fire: color('#d9805f'),
  ice: color('#9cc7c4'),
  electric: color('#7fa6cf'),
  frost: color('#8fa9d6'),
  physical: color('#cdb766'),
  ether: color('#d07a97'),
  wind: color('#93a9d0'),
  lumiflux: color('#d6a3bc'),
}

const zzzColors = {
  contentZzz: color('#35282e'),
  mindscapeActive: color('#c39a6b'),
  mindscapeInactive: color('#5D5D5D'),
  ...elementColors,
  rankS: color('#e0a457'),
  rankA: color('#c08ad0'),
  rankB: color('#7fb0d2'),
}

type ZzzColors = typeof zzzColors
type ElementColors = Record<keyof typeof elementColors, true>

declare module '@mui/material/styles' {
  interface Palette extends ZzzColors {}
  interface PaletteOptions extends Partial<ZzzColors> {}
}

declare module '@mui/material/Button' {
  interface ButtonPropsColorOverrides extends ElementColors {}
}

declare module '@mui/material/Chip' {
  interface ChipPropsColorOverrides extends ElementColors {}
}

declare module '@mui/material/InputBase' {
  interface InputBasePropsColorOverrides extends ElementColors {}
}

declare module '@mui/material/SvgIcon' {
  interface SvgIconPropsColorOverrides extends ElementColors {}
}

const displayFont = '"League Gothic", "Libre Franklin Variable", sans-serif'

// The same values as in the app's styles.css, for what still uses MUI.
export const theme = createTheme({
  ...commonTheme,
  typography: {
    button: {
      textTransform: 'none',
    },
    fontFamily: '"Libre Franklin Variable", sans-serif',
    h1: { fontFamily: displayFont },
    h2: { fontFamily: displayFont },
    h3: { fontFamily: displayFont },
  },
  palette: {
    ...commonTheme.palette,
    ...zzzColors,
  },
  shape: {
    borderRadius: 8,
  },
})
