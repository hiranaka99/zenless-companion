export const isDev = process.env['NODE_ENV'] === 'development'

export const shouldShowDevComponents =
  isDev || process.env['NX_SHOW_DEV_COMPONENTS'] === 'true'
