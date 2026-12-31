import type {
  LiveImportConnection,
  LiveImportSource,
  LiveImportTransport,
} from '@zenless-companion/zzz/db-ui'
import { demoMode } from '@zenless-companion/zzz/util'
import { useSyncExternalStore } from 'react'

// Only the desktop main window has these read-only commands. No endpoint,
// Run controls or Fetcher request body crosses this boundary.
type InventoryWindow = typeof window & {
  __COMPANION_GAME_SYNC__?: 'real' | 'synthetic'
  __TAURI_INTERNALS__: {
    invoke<T>(command: string, args?: { id: number }): Promise<T>
  }
}

// Game sync labels real and synthetic inventory differently. Accept only the
// one this build was made for.
const realCapture =
  (window as InventoryWindow).__COMPANION_GAME_SYNC__ === 'real'
const managedInventory: LiveImportTransport = {
  realCapture,
  origin: realCapture ? 'https://managed.invalid' : 'https://synthetic.invalid',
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

// The host invalidates our selection. The notification carries no authority:
// only the host can tell us which source and opt-in session are current.
const listeners = new Set<() => void>()
function subscribe(notify: () => void) {
  listeners.add(notify)
  return () => listeners.delete(notify)
}

let selection: LiveImportSource = { kind: 'hosted' }
let revision = 0
function publish(next: LiveImportSource) {
  selection = next
  for (const notify of listeners) notify()
}
async function refresh() {
  const request = ++revision
  // Withdraw the old lease before waiting for IPC. Stay offline on failure.
  publish({ kind: 'pending' })
  const ipc = (window as InventoryWindow).__TAURI_INTERNALS__
  try {
    const [standalone, generation, syncing] =
      await ipc.invoke<[boolean, number, boolean]>('inventory_source')
    if (revision !== request) return
    const session = String(generation)
    publish(
      standalone
        ? { kind: 'standalone', session }
        : {
            kind: 'managed',
            session,
            transport: managedInventory,
            syncing,
          }
    )
  } catch {
    // Reloading retries the read without choosing another source.
  }
}
if (!demoMode && '__COMPANION_GAME_SYNC__' in window) {
  window.addEventListener('inventory-source-changed', refresh)
  void refresh()
}

export function useInventorySource() {
  return useSyncExternalStore(subscribe, () => selection)
}

export function loadSettingsPage() {
  return import('./DesktopSettingsPage.js')
}

export function loadPullsPage() {
  return import('./DesktopPullsPage.js')
}
