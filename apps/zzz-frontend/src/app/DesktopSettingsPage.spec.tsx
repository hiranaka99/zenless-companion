import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import {
  DatabaseProvider,
  LiveImportProvider,
} from '@zenless-companion/zzz/db-ui'
import { I18nextProvider } from 'react-i18next'
import { afterEach, expect, it, vi } from 'vitest'
import DesktopSettingsPage from './DesktopSettingsPage'
import { i18n } from './settingsTestUtils'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

function openSettings() {
  render(
    <I18nextProvider i18n={i18n}>
      <DatabaseProvider>
        <LiveImportProvider>
          <DesktopSettingsPage />
        </LiveImportProvider>
      </DatabaseProvider>
    </I18nextProvider>
  )
}

const idle = {
  status: 'Service not connected',
  canStart: true,
  canStop: false,
  standalone: false,
  canSwitch: true,
  canExport: true,
  exporting: false,
  result: null,
}

it('omits controls in the ordinary desktop build without a controller', () => {
  const invoke = vi.fn()
  vi.stubGlobal('__TAURI_INTERNALS__', { invoke })
  openSettings()
  expect(screen.queryByText('Game sync')).toBeNull()
  expect(screen.getByText('Live Import')).toBeTruthy()
  expect(invoke).not.toHaveBeenCalled()
})

it('follows tray changes and only asks to stop after the player clicks Stop', async () => {
  const invoke = vi
    .fn()
    .mockResolvedValueOnce(idle)
    .mockResolvedValueOnce({
      ...idle,
      canStart: false,
      canStop: true,
      canExport: false,
      status: 'Running — synthetic service',
    })
    .mockResolvedValueOnce({ ...idle, result: 'Export saved' })
  vi.stubGlobal('__COMPANION_GAME_SYNC__', 'installed')
  vi.stubGlobal('__TAURI_INTERNALS__', { invoke })
  openSettings()
  const sync = await screen.findByRole('switch', { name: 'Game sync' })
  expect(sync.getAttribute('aria-checked')).toBe('false')
  await act(async () => {
    window.dispatchEvent(
      new CustomEvent('game-sync-changed', { detail: 'start' })
    )
  })
  expect(
    screen.getByRole<HTMLButtonElement>('switch', {
      name: 'Export JSON on stop',
    }).disabled
  ).toBe(true)
  expect(sync.getAttribute('aria-checked')).toBe('true')
  fireEvent.click(sync)
  await screen.findByText('Export saved')
  expect(sync.getAttribute('aria-checked')).toBe('false')
  expect(invoke.mock.calls).toEqual([
    ['game_sync', { action: 'read' }],
    ['game_sync', { action: 'read' }],
    ['game_sync', { action: 'stop' }],
  ])
})
