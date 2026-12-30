import { Button } from '@zenless-companion/zzz/kit/button'
import { Switch } from '@zenless-companion/zzz/kit/switch'
import {
  ToggleGroup,
  ToggleGroupItem,
} from '@zenless-companion/zzz/kit/toggle-group'
import PageSettings from '@zenless-companion/zzz/page-settings'
import { SettingsSection } from '@zenless-companion/zzz/ui/settings'
import { FileJsonIcon, PlayIcon, SquareIcon } from 'lucide-react'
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
type Panel = {
  standalone: boolean
  status: string
  canStart: boolean
  canStop: boolean
  canSwitch: boolean
  canExport: boolean
  exporting: boolean
  result: string | null
}
type DesktopWindow = typeof window & {
  __COMPANION_GAME_SYNC__?: string
  __TAURI_INTERNALS__: {
    invoke(command: 'game_sync', args: { action: Action }): Promise<Panel>
  }
}

export default function DesktopSettingsPage() {
  const host = window as DesktopWindow
  return (
    <PageSettings>
      {host.__COMPANION_GAME_SYNC__ === 'installed' && <GameSync host={host} />}
    </PageSettings>
  )
}

function GameSync({ host }: { host: DesktopWindow }) {
  const exportId = useId()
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
  const idle =
    panel.status === 'Service not connected' ||
    panel.status === 'Stopped — service disconnected'
  return (
    <SettingsSection
      title={
        <span className="flex items-center justify-between gap-3">
          Game sync
          {!panel.standalone && (
            <Button
              className="font-sans"
              variant={panel.canStop ? 'outline' : 'default'}
              disabled={busy || (!panel.canStart && !panel.canStop)}
              onClick={() => request(panel.canStop ? 'stop' : 'start')}
            >
              {panel.canStop ? (
                <>
                  <SquareIcon />
                  Stop sync
                </>
              ) : (
                <>
                  <PlayIcon />
                  Start sync
                </>
              )}
            </Button>
          )}
        </span>
      }
    >
      <p role="status" className="flex items-center gap-2">
        <span
          aria-hidden
          className={
            panel.canStop && panel.status.startsWith('Running')
              ? 'size-2 shrink-0 rounded-full bg-positive'
              : 'size-2 shrink-0 rounded-full bg-muted-foreground'
          }
        />
        {idle ? 'Private pilot. Sync uses test inventory only.' : panel.status}
      </p>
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
          <p className="text-sm text-muted-foreground">
            Use standalone Fetcher for new Pull history.
          </p>
        </div>
      )}
      {(panel.result || (panel.exporting && !panel.standalone)) && (
        <div
          className="flex flex-wrap items-center gap-2 text-sm"
          aria-live="polite"
        >
          {panel.result}
          <Button
            variant="link"
            size="sm"
            className="h-auto p-0"
            disabled={busy}
            onClick={() => request('exportDetails')}
          >
            Export details
          </Button>
        </div>
      )}
    </SettingsSection>
  )
}
