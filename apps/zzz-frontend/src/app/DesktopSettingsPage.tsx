import { useLiveImport } from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Switch } from '@zenless-companion/zzz/kit/switch'
import {
  ToggleGroup,
  ToggleGroupItem,
} from '@zenless-companion/zzz/kit/toggle-group'
import PageSettings, {
  LiveImportContent,
  LiveImportSection,
} from '@zenless-companion/zzz/page-settings'
import { SettingsSection } from '@zenless-companion/zzz/ui/settings'
import { FileJsonIcon } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState } from 'react'

type Action =
  | 'read'
  | 'start'
  | 'stop'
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
  canSwitch: boolean
  canExport: boolean
  exporting: boolean
  result: string | null
  readsPulls: boolean
  /** Null unless the current run reads Pull history. */
  pulls: Pulls | null
}
type Pulls =
  | { state: 'unsupported' | 'waiting' | 'failed' }
  | { state: 'reading' | 'read'; count: number }
type DesktopWindow = typeof window & {
  __COMPANION_GAME_SYNC__?: 'real' | 'synthetic'
  __TAURI_INTERNALS__: {
    invoke(command: 'game_sync', args: { action: Action }): Promise<Panel>
  }
}

// A completed result survives restarts and runs with export turned off.
// Keep native warnings (including a backup taken before a gap) intact.
function exportMessage(result: string) {
  if (result === 'Export pending' || result.startsWith('Settings unchanged'))
    return result
  if (result.startsWith('Export '))
    return result.replace(/^Export /, 'Last export ')
  return `Last export · ${result}`
}

function pullsMessage(pulls: Pulls | null) {
  switch (pulls?.state) {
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
    default:
      return 'Asks HoYoverse for your pulls with the game’s temporary access key. Open Search History in ZZZ while Game sync is on.'
  }
}

export default function DesktopSettingsPage() {
  const host = window as DesktopWindow
  const { followsGameSync } = useLiveImport()
  if (!host.__COMPANION_GAME_SYNC__) return <PageSettings />
  return (
    <PageSettings>
      <GameSync host={host} />
      {!followsGameSync && <LiveImportSection />}
    </PageSettings>
  )
}

function GameSync({ host }: { host: DesktopWindow }) {
  const { managed, followsGameSync, enabled } = useLiveImport()
  const syncId = useId()
  const exportId = useId()
  const pullsId = useId()
  const [panel, setPanel] = useState<Panel>()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const revision = useRef(0)
  // The tray can change state while Settings is open. An event only requests
  // a fresh read. It never supplies a command or authoritative state.
  const request = useCallback(
    async (action: Action) => {
      const id = ++revision.current
      if (action !== 'read') setBusy(true)
      try {
        const state = await host.__TAURI_INTERNALS__.invoke('game_sync', {
          action,
        })
        if (id === revision.current) {
          setPanel(state)
          setFailed(false)
        }
      } catch {
        if (id === revision.current) setFailed(true)
      } finally {
        if (action !== 'read') setBusy(false)
      }
    },
    [host]
  )
  useEffect(() => {
    const read = () => void request('read')
    host.addEventListener('game-sync-changed', read)
    read()
    return () => {
      host.removeEventListener('game-sync-changed', read)
      revision.current++
    }
  }, [host, request])

  if (!panel || failed)
    return (
      <SettingsSection title="Game sync">
        {failed ? (
          <div role="alert" className="flex items-center gap-3">
            Game sync controls are unavailable. Check the tray.
            <Button size="sm" variant="outline" onClick={() => request('read')}>
              Retry
            </Button>
          </div>
        ) : (
          <p>Checking Game sync…</p>
        )}
      </SettingsSection>
    )
  const showInventory = managed && followsGameSync && enabled && panel.canStop
  return (
    <SettingsSection
      title={
        panel.standalone ? (
          'Game sync'
        ) : (
          <span className="flex items-center justify-between gap-3 max-md:min-h-11">
            <label htmlFor={syncId} className="flex-1 cursor-pointer">
              Game sync
            </label>
            <Switch
              id={syncId}
              checked={panel.canStop}
              disabled={busy || (!panel.canStart && !panel.canStop)}
              onCheckedChange={(on) => request(on ? 'start' : 'stop')}
            />
          </span>
        )
      }
    >
      {panel.standalone ? (
        !enabled && (
          <p role="status">
            Start Live Import in Fetcher, then turn on Live Import below.
          </p>
        )
      ) : showInventory ? (
        <LiveImportContent />
      ) : (
        <p role="status">
          {panel.status ??
            (host.__COMPANION_GAME_SYNC__ === 'real'
              ? 'Turn on before logging in to ZZZ.'
              : 'This build syncs test inventory only.')}
        </p>
      )}
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>Source</span>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            aria-label="Game sync source"
            value={panel.standalone ? 'standalone' : 'managed'}
            disabled={busy || !panel.canSwitch}
            onValueChange={(source) => {
              if (source === 'managed' || source === 'standalone')
                void request(source)
            }}
          >
            <ToggleGroupItem
              className="data-[state=on]:text-primary"
              value="managed"
            >
              Companion
            </ToggleGroupItem>
            <ToggleGroupItem
              className="data-[state=on]:text-primary"
              value="standalone"
            >
              Standalone Fetcher
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
      </div>
      {!panel.standalone && (
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={pullsId}>Save pull history</label>
            <Switch
              id={pullsId}
              aria-describedby={`${pullsId}-status`}
              disabled={busy || !panel.canStart}
              checked={panel.readsPulls}
              onCheckedChange={(on) =>
                request(on ? 'readPulls' : 'ignorePulls')
              }
            />
          </div>
          <p
            id={`${pullsId}-status`}
            className="text-sm text-muted-foreground"
            aria-live="polite"
          >
            {pullsMessage(panel.pulls)}
          </p>
        </div>
      )}
      {!panel.standalone && (
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor={exportId}>Export JSON on stop</label>
            <div className="flex items-center gap-3">
              {panel.exporting && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy || !panel.canExport}
                  onClick={() => request('chooseExport')}
                >
                  <FileJsonIcon />
                  Change file
                </Button>
              )}
              <Switch
                id={exportId}
                disabled={busy || !panel.canExport}
                checked={panel.exporting}
                onCheckedChange={(enabled) =>
                  request(enabled ? 'chooseExport' : 'disableExport')
                }
              />
            </div>
          </div>
          {(panel.result || panel.exporting) && (
            <div
              className="flex flex-wrap items-center gap-2 text-sm"
              aria-live="polite"
            >
              {panel.result && (
                <span className="text-muted-foreground">
                  {exportMessage(panel.result)}
                </span>
              )}
              <Button
                variant="link"
                size="sm"
                aria-label="Export details"
                className="h-auto p-0"
                disabled={busy}
                onClick={() => request('exportDetails')}
              >
                {panel.result ? 'Details' : 'Export details'}
              </Button>
            </div>
          )}
        </div>
      )}
    </SettingsSection>
  )
}
