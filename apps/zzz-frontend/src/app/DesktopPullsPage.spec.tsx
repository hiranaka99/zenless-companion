import { act, cleanup, render, screen } from '@testing-library/react'
import {
  DatabaseProvider,
  LiveImportProvider,
} from '@zenless-companion/zzz/db-ui'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import DesktopPullsPage from './DesktopPullsPage'
import { i18n } from './settingsTestUtils'

// The page has status messages of its own. These tests are about the notice.
vi.mock('@zenless-companion/zzz/page-pulls', () => ({ default: () => null }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

function openPulls() {
  render(
    <I18nextProvider i18n={i18n}>
      <DatabaseProvider>
        <LiveImportProvider>
          <MemoryRouter>
            <DesktopPullsPage />
          </MemoryRouter>
        </LiveImportProvider>
      </DatabaseProvider>
    </I18nextProvider>
  )
}

it('follows a run from Search History to the finished read', async () => {
  let pulls: object | null = { state: 'waiting' }
  const invoke = vi.fn(async () => ({ pulls }))
  vi.stubGlobal('__COMPANION_GAME_SYNC__', 'real')
  vi.stubGlobal('__TAURI_INTERNALS__', { invoke })
  openPulls()
  await screen.findByText(/Open Search History in ZZZ/)
  const change = (next: typeof pulls) => {
    pulls = next
    return act(
      async () => void window.dispatchEvent(new Event('game-sync-changed'))
    )
  }
  await change({ state: 'reading', count: 40 })
  expect(screen.getByRole('status').textContent).toBe('Reading pulls… 40')
  // Nothing is linked here, so the page must not suggest they were kept.
  await change({ state: 'read', count: 60 })
  expect(screen.getByRole('status').textContent).toMatch(
    /60 pulls read.*aren’t saved in this database/
  )
  await change(null)
  expect(screen.queryByRole('status')).toBeNull()
  // The page only ever reads.
  expect(
    new Set(invoke.mock.calls.map((call) => JSON.stringify(call)))
  ).toEqual(new Set([JSON.stringify(['game_sync', { action: 'read' }])]))
})

it('says nothing in the ordinary desktop build', () => {
  const invoke = vi.fn()
  vi.stubGlobal('__TAURI_INTERNALS__', { invoke })
  openPulls()
  expect(screen.queryByRole('status')).toBeNull()
  expect(invoke).not.toHaveBeenCalled()
})
