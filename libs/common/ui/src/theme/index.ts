import { createTheme, type PaletteColor } from '@mui/material'

declare module '@mui/material/styles' {
  interface Palette extends SharedColors {}
  interface PaletteOptions extends Partial<SharedColors> {}
}

const defaultTheme = createTheme({
  palette: {
    tonalOffset: 0.1,
    mode: 'dark',
  },
})

function color(main: string): PaletteColor {
  return defaultTheme.palette.augmentColor({ color: { main } })
}

const sharedColors = {
  contentNormal: color('#20171b'),
  contentDark: color('#1a1316'),
  contentLight: color('#2f242a'),
  brand500: color('#4a313d'),
  neutral100: color('#f5ece5'),
  neutral200: color('#eadfd8'),
  neutral300: color('#bfafac'),
  neutral400: color('#a08f8d'),
  neutral700: color('#20171b'),
  neutral800: color('#100c0e'),
  neutral900: color('#141012'),
}
type SharedColors = typeof sharedColors

export const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: color('#c39a6b'),
    secondary: color('#8d7680'),
    success: color('#9cb58a'),
    warning: color('#e0a457'),
    error: color('#d9786c'),
    background: {
      default: '#141012',
      paper: '#141012',
    },
    info: color('#93a9d0'),
    text: {
      primary: '#eadfd8',
      secondary: '#bfafac',
    },
    ...sharedColors,
  },
  typography: {
    button: {
      textTransform: 'none',
    },
  },
  // In line with the layers of the kit, whose dialogs and menus are at 50
  zIndex: {
    fab: 30,
    speedDial: 30,
    appBar: 40,
    drawer: 50,
    modal: 50,
    snackbar: 60,
    tooltip: 70,
  },
  components: {
    MuiAppBar: {
      defaultProps: {
        enableColorOnDark: true,
      },
    },
    MuiPaper: {
      defaultProps: {
        elevation: 0,
      },
    },
    MuiButton: {
      defaultProps: {
        variant: 'contained',
        disableElevation: true,
      },
      variants: [
        {
          props: { variant: 'outlined', color: 'inherit' },
          style: { borderColor: 'var(--input)' },
        },
      ],
    },
    MuiButtonGroup: {
      defaultProps: {
        variant: 'contained',
        disableElevation: true,
      },
    },
    MuiList: {
      styleOverrides: {
        root: {
          padding: 0,
          marginTop: defaultTheme.spacing(1),
          marginBottom: defaultTheme.spacing(1),
        },
      },
    },
    MuiTypography: {
      styleOverrides: {
        root: {
          '& ul': {
            margin: 0,
            paddingLeft: defaultTheme.spacing(3),
          },
        },
      },
    },
    MuiCardContent: {
      styleOverrides: {
        root: {
          [defaultTheme.breakpoints.down('sm')]: {
            padding: defaultTheme.spacing(1),
            '&:last-child': {
              paddingBottom: defaultTheme.spacing(1),
            },
          },
          [defaultTheme.breakpoints.up('sm')]: {
            '&:last-child': {
              paddingBottom: defaultTheme.spacing(2),
            },
          },
        },
      },
    },
    MuiPopper: {
      styleOverrides: {
        root: {
          '&:has(> div[style*="opacity: 0"])': {
            pointerEvents: 'none',
          },
        },
      },
    },
    MuiModal: {
      styleOverrides: {
        root: {
          '&:has(> div[style*="opacity: 0"])': {
            pointerEvents: 'none',
          },
        },
      },
    },
  },
})
