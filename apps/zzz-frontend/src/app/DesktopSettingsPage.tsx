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
import { useId } from 'react'
import { gameSyncBuild, pullsMessage, useGameSyncPanel } from './gameSyncPanel'

// A completed result survives restarts and runs with export turned off.
// Keep native warnings (including a backup taken before a gap) intact.
function exportMessage(result: string) {
  if (result === 'Export pending' || result.startsWith('Settings unchanged'))
    return result
  if (result.startsWith('Export '))
    return result.replace(/^Export /, 'Last export ')
  return `Last export · ${result}`
}

export default function DesktopSettingsPage() {
  const { followsGameSync } = useLiveImport()
  if (!gameSyncBuild()) return <PageSettings />
  return (
    <PageSettings>
      <GameSync />
      {!followsGameSync && <LiveImportSection />}
    </PageSettings>
  )
}

function GameSync() {
  const { managed, followsGameSync, enabled } = useLiveImport()
  const syncId = useId()
  const launchId = useId()
  const closeId = useId()
  const exportId = useId()
  const pullsId = useId()
  const { panel, busy, failed, request } = useGameSyncPanel()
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
            (gameSyncBuild() === 'real'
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
      {(!panel.standalone || panel.startOnLaunch) && (
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={launchId}>Start syncing when Companion opens</label>
            <Switch
              id={launchId}
              aria-describedby={`${launchId}-hint`}
              disabled={busy}
              checked={panel.startOnLaunch}
              onCheckedChange={(on) =>
                request(on ? 'startOnLaunch' : 'startManually')
              }
            />
          </div>
          <p id={`${launchId}-hint`} className="text-sm text-muted-foreground">
            {panel.standalone
              ? 'Companion will use built-in Game sync next time it opens.'
              : gameSyncBuild() === 'real'
                ? 'Windows may ask for administrator approval each time.'
                : 'Changes take effect next time Companion opens.'}
          </p>
        </div>
      )}
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={closeId}>Close Companion when ZZZ closes</label>
        <Switch
          id={closeId}
          disabled={busy}
          checked={panel.closeWithGame}
          onCheckedChange={(on) => request(on ? 'closeWithGame' : 'stayOpen')}
        />
      </div>
      {panel.preferenceError && <p role="alert">{panel.preferenceError}</p>}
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
            {panel.pulls
              ? pullsMessage(panel.pulls)
              : 'Asks HoYoverse for your pulls with the game’s temporary access key. Open Search History in ZZZ while Game sync is on.'}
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
