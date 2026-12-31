import { useCallback, useEffect, useRef, useState } from 'react'

type Action =
  | 'read'
  | 'start'
  | 'stop'
  | 'startOnLaunch'
  | 'startManually'
  | 'closeWithGame'
  | 'stayOpen'
  | 'managed'
  | 'standalone'
  | 'chooseExport'
  | 'disableExport'
  | 'exportDetails'
  | 'readPulls'
  | 'ignorePulls'
type Panel = {
  standalone: boolean
  /** Null while there is nothing to explain. */
  status: string | null
  canStart: boolean
  canStop: boolean
  startOnLaunch: boolean
  closeWithGame: boolean
  preferenceError: string | null
  canSwitch: boolean
  canExport: boolean
  exporting: boolean
  result: string | null
  readsPulls: boolean
  /** Null unless the current run reads Pull history. */
  pulls: Pulls | null
}
export type Pulls =
  | { state: 'unsupported' | 'waiting' | 'failed' }
  | { state: 'reading' | 'read'; count: number }
type DesktopWindow = typeof window & {
  __COMPANION_GAME_SYNC__?: 'real' | 'synthetic'
  __TAURI_INTERNALS__: {
    invoke(command: 'game_sync', args: { action: Action }): Promise<Panel>
  }
}

/** Undefined in desktop builds without Game sync. */
export function gameSyncBuild() {
  return (window as DesktopWindow).__COMPANION_GAME_SYNC__
}

export function useGameSyncPanel() {
  const [panel, setPanel] = useState<Panel>()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const revision = useRef(0)
  // The tray can change state while a page is open. An event only requests
  // a fresh read. It never supplies a command or authoritative state.
  const request = useCallback(async (action: Action) => {
    const id = ++revision.current
    if (action !== 'read') setBusy(true)
    try {
      const state = await (window as DesktopWindow).__TAURI_INTERNALS__.invoke(
        'game_sync',
        { action }
      )
      if (id === revision.current) {
        setPanel(state)
        setFailed(false)
      }
    } catch {
      if (id === revision.current) setFailed(true)
    } finally {
      if (action !== 'read') setBusy(false)
    }
  }, [])
  useEffect(() => {
    const read = () => void request('read')
    window.addEventListener('game-sync-changed', read)
    read()
    return () => {
      window.removeEventListener('game-sync-changed', read)
      revision.current++
    }
  }, [request])
  return { panel, busy, failed, request }
}

export function pullsMessage(pulls: Pulls) {
  switch (pulls.state) {
    case 'waiting':
      return 'Open Search History in ZZZ to read your pulls.'
    case 'reading':
      return `Reading pulls… ${pulls.count}`
    case 'read':
      return `${pulls.count} ${pulls.count === 1 ? 'pull' : 'pulls'} read.`
    case 'failed':
      return 'Some pulls couldn’t be read. Open Search History in ZZZ again.'
    case 'unsupported':
      return 'Pull history isn’t available for this game version or region.'
  }
}
