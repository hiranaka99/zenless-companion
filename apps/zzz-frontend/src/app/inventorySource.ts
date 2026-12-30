// Desktop mode replaces this module. Hosted builds only use the WebSocket.
export function useInventorySource() {
  return { kind: 'hosted' } as const
}
