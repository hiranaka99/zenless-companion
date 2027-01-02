// Desktop mode replaces this module. Hosted builds only use the WebSocket.
export function useInventorySource() {
  return { kind: 'hosted' } as const
}

export function loadSettingsPage() {
  return import('@zenless-companion/zzz/page-settings')
}

export function loadPullsPage() {
  return import('@zenless-companion/zzz/page-pulls')
}

/** The site is always current. */
export function UpdateNotice() {
  return null
}
