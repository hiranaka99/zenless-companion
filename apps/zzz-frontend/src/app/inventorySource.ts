import type { LiveImportTransport } from '@zenless-companion/zzz/db-ui'

// Desktop mode replaces this module. Hosted builds only use the WebSocket.
export const inventoryTransport: LiveImportTransport | undefined = undefined
