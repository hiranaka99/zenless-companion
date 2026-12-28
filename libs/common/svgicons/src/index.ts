import type { IconProps } from './createIcon'

export * from './createIcon'
export * from './icons/AnvilIcon'

export const iconInlineProps: IconProps & { fontSize: 'inherit' } = {
  fontSize: 'inherit',
  style: {
    verticalAlign: '-10%',
  },
}
