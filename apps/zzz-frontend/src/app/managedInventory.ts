import type {
  LiveImportConnection,
  LiveImportTransport,
} from '@zenless-companion/zzz/db-ui'

// Only the private main window has these commands. No endpoint, source,
// Run controls or Fetcher request body crosses this boundary.
type InventoryWindow = typeof window & {
  __TAURI_INTERNALS__: {
    invoke<T>(command: string, args?: { id: number }): Promise<T>
  }
}

const managedInventory: LiveImportTransport = {
  origin: 'https://synthetic.invalid',
  open() {
    const ipc = (window as InventoryWindow).__TAURI_INTERNALS__
    let closed = false
    let id: number | undefined
    function detach() {
      if (id !== undefined) {
        void ipc.invoke('unsubscribe_inventory', { id }).catch(() => {})
        id = undefined
      }
    }
    const stream: LiveImportConnection = {
      close() {
        closed = true
        window.removeEventListener('pagehide', close)
        detach()
      },
    }
    function close() {
      stream.close()
      stream.onclose?.(new CloseEvent('close', { code: 1001 }))
    }
    async function read() {
      try {
        id = await ipc.invoke<number>('subscribe_inventory')
        if (closed) return detach()
        while (!closed) {
          const data = await ipc.invoke<string>('next_inventory', { id })
          if (!closed) stream.onmessage?.(new MessageEvent('message', { data }))
        }
      } catch {
        if (!closed) close()
      }
    }
    window.addEventListener('pagehide', close)
    void read()
    return stream
  },
}

export const inventoryTransport =
  '__COMPANION_GAME_SYNC__' in window ? managedInventory : undefined
