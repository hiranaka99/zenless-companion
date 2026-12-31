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
  status: null as string | null,
  canStart: true,
  canStop: false,
  startOnLaunch: false,
  closeWithGame: false,
  preferenceError: null,
  standalone: false,
  canSwitch: true,
  canExport: true,
  exporting: false,
  result: null,
  readsPulls: false,
  pulls: null as object | null,
}

it('omits controls in the ordinary desktop build without a controller', () => {
  const invoke = vi.fn()
  vi.stubGlobal('__TAURI_INTERNALS__', { invoke })
  openSettings()
  expect(screen.queryByText('Game sync')).toBeNull()
  expect(screen.getByText('Live Import')).toBeTruthy()
  expect(invoke).not.toHaveBeenCalled()
})

it('keeps launch and close independent of the current run and follows saved choices', async () => {
  const running = { ...idle, canStart: false, canStop: true }
  const launch = { ...running, startOnLaunch: true }
  const invoke = vi
    .fn()
    .mockResolvedValueOnce(running)
    .mockResolvedValueOnce(launch)
    .mockResolvedValueOnce({ ...launch, preferenceError: 'Couldn’t save' })
    .mockResolvedValueOnce({ ...launch, closeWithGame: true })
    .mockResolvedValueOnce({ ...running, closeWithGame: true })
    .mockResolvedValueOnce(running)
  vi.stubGlobal('__COMPANION_GAME_SYNC__', 'real')
  vi.stubGlobal('__TAURI_INTERNALS__', { invoke })
  openSettings()
  const start = await screen.findByRole('switch', {
    name: 'Start syncing when Companion opens',
  })
  const close = screen.getByRole('switch', {
    name: 'Close Companion when ZZZ closes',
  })
  await act(async () => void fireEvent.click(start))
  expect(start.getAttribute('aria-checked')).toBe('true')
  await act(async () => void fireEvent.click(close))
  expect(screen.getByRole('alert').textContent).toBe('Couldn’t save')
  expect(close.getAttribute('aria-checked')).toBe('false')
  await act(async () => void fireEvent.click(close))
  await act(async () => void fireEvent.click(start))
  expect(start.getAttribute('aria-checked')).toBe('false')
  expect(close.getAttribute('aria-checked')).toBe('true')
  await act(async () => void fireEvent.click(close))
  expect(close.getAttribute('aria-checked')).toBe('false')
  expect(invoke.mock.calls.map(([, args]) => args.action)).toEqual([
    'read',
    'startOnLaunch',
    'closeWithGame',
    'closeWithGame',
    'startManually',
    'stayOpen',
  ])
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
      status: 'Running — test inventory',
    })
    .mockResolvedValueOnce({ ...idle, result: 'Export saved' })
  vi.stubGlobal('__COMPANION_GAME_SYNC__', 'synthetic')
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
  await screen.findByText('Last export saved')
  expect(sync.getAttribute('aria-checked')).toBe('false')
  expect(invoke.mock.calls).toEqual([
    ['game_sync', { action: 'read' }],
    ['game_sync', { action: 'read' }],
    ['game_sync', { action: 'stop' }],
  ])
})

it('retains the last export warning and hides it in standalone mode', async () => {
  const result = 'Export saved — last complete inventory before a gap'
  const invoke = vi
    .fn()
    .mockResolvedValueOnce({ ...idle, result })
    .mockResolvedValueOnce({
      ...idle,
      standalone: true,
      result,
    })
  vi.stubGlobal('__COMPANION_GAME_SYNC__', 'synthetic')
  vi.stubGlobal('__TAURI_INTERNALS__', { invoke })
  openSettings()
  await screen.findByText(
    'Last export saved — last complete inventory before a gap'
  )
  expect(screen.getByText(/test inventory only/i)).toBeTruthy()
  fireEvent.click(screen.getByText('Standalone Fetcher'))
  await screen.findByText(/Start Live Import in Fetcher/)
  expect(screen.queryByText(/before a gap/)).toBeNull()
  expect(screen.queryByRole('switch', { name: 'Game sync' })).toBeNull()
  expect(screen.getByRole('switch', { name: 'Live Import' })).toBeTruthy()
  expect(invoke).toHaveBeenLastCalledWith('game_sync', { action: 'standalone' })
})

it('keeps a pending save and its details separate from previous results', async () => {
  const invoke = vi.fn().mockResolvedValue({
    ...idle,
    canStart: false,
    canStop: true,
    canExport: false,
    exporting: true,
    status: 'Running — test inventory',
    result: 'Export pending',
  })
  vi.stubGlobal('__COMPANION_GAME_SYNC__', 'synthetic')
  vi.stubGlobal('__TAURI_INTERNALS__', { invoke })
  openSettings()
  await screen.findByText('Export pending')
  expect(screen.queryByText(/Last export/)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Export details' }))
  expect(invoke).toHaveBeenLastCalledWith('game_sync', {
    action: 'exportDetails',
  })
})

it('says why a run ended until the player starts another', async () => {
  const status = 'Permission declined — turn Game sync back on to try again'
  const invoke = vi.fn().mockResolvedValue({ ...idle, status })
  vi.stubGlobal('__COMPANION_GAME_SYNC__', 'real')
  vi.stubGlobal('__TAURI_INTERNALS__', { invoke })
  openSettings()
  await screen.findByText(status)
  expect(screen.queryByText(/before logging in/)).toBeNull()
})

it('tells players to start a real run before logging in', async () => {
  const invoke = vi.fn().mockResolvedValue(idle)
  vi.stubGlobal('__COMPANION_GAME_SYNC__', 'real')
  vi.stubGlobal('__TAURI_INTERNALS__', { invoke })
  openSettings()
  await screen.findByText('Turn on before logging in to ZZZ.')
  expect(screen.queryByText(/test inventory/i)).toBeNull()
})

it('reads pulls only after the player opts in and shows how far it got', async () => {
  const running = {
    ...idle,
    canStart: false,
    canStop: true,
    readsPulls: true,
    pulls: { state: 'waiting' },
  }
  const invoke = vi
    .fn()
    .mockResolvedValueOnce(idle)
    .mockResolvedValueOnce({ ...idle, readsPulls: true })
    .mockResolvedValueOnce(running)
    .mockResolvedValueOnce({
      ...running,
      pulls: { state: 'read', count: 25 },
    })
  vi.stubGlobal('__COMPANION_GAME_SYNC__', 'real')
  vi.stubGlobal('__TAURI_INTERNALS__', { invoke })
  openSettings()
  const pulls = await screen.findByRole<HTMLButtonElement>('switch', {
    name: 'Save pull history',
  })
  expect(pulls.getAttribute('aria-checked')).toBe('false')
  expect(screen.getByText(/Asks HoYoverse/)).toBeTruthy()
  await act(async () => void fireEvent.click(pulls))
  expect(invoke).toHaveBeenLastCalledWith('game_sync', { action: 'readPulls' })
  expect(pulls.getAttribute('aria-checked')).toBe('true')
  const changed = () =>
    act(async () => void window.dispatchEvent(new Event('game-sync-changed')))
  await changed()
  expect(screen.getByText(/Open Search History in ZZZ to read/)).toBeTruthy()
  expect(pulls.disabled).toBe(true)
  await changed()
  expect(screen.getByText('25 pulls read.')).toBeTruthy()
})
