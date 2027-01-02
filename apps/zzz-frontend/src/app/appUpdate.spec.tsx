import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

declare const __VERSION__: string

const fetchReleases = vi.fn()
beforeEach(() => {
  localStorage.clear()
  // Each test is a new launch.
  vi.resetModules()
  fetchReleases.mockReset()
  vi.stubGlobal('fetch', fetchReleases)
})
afterEach(() => vi.useRealTimers())

const release = (
  version: string,
  { withdrawn = false, prerelease = false } = {}
) => ({
  tag_name: `v${version}`,
  html_url: `https://github.com/notes/${version}`,
  draft: false,
  prerelease,
  assets: withdrawn
    ? []
    : ['.exe.sha256', '.exe'].map((end) => ({
        name: `Zenless-Companion-v${version}-windows-x64${end}`,
        browser_download_url: `https://github.com/download/${version}${end}`,
      })),
})
const answer = (...releases: object[]) =>
  fetchReleases.mockImplementation(async () => Response.json(releases))

async function launch(path = '/') {
  const { UpdateNotice } = await import('./UpdateNotice.js')
  const { UpdateSettings } = await import('./UpdateSettings.js')
  return act(async () =>
    render(
      <MemoryRouter initialEntries={[path]}>
        <UpdateNotice />
        {path === '/settings' && <UpdateSettings />}
      </MemoryRouter>
    )
  )
}
const href = (name: string) =>
  screen.getByRole('link', { name }).getAttribute('href')

it('offers the newest version that can be downloaded', async () => {
  answer(
    release('99.11.0', { withdrawn: true }),
    release('99.12.0', { prerelease: true }),
    release('99.9.0'),
    release('99.10.0')
  )
  await launch()
  expect(screen.getByRole('status').textContent).toMatch(
    /^Companion 99\.10\.0 is available/
  )
  expect(href('Download')).toBe('https://github.com/download/99.10.0.exe')
  expect(href('What’s new')).toBe('https://github.com/notes/99.10.0')
  expect(String(fetchReleases.mock.calls[0][0])).toBe(
    'https://api.github.com/repos/hiranaka99/zenless-companion/releases?per_page=20'
  )
})

it('ignores the running version and older ones', async () => {
  answer(release(__VERSION__), release('0.99.99'))
  await launch()
  expect(fetchReleases).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('status')).toBeNull()
})

it('hides only the dismissed version', async () => {
  answer(release('99.0.0'))
  const { unmount } = await launch()
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss this update' }))
  expect(screen.queryByRole('status')).toBeNull()
  unmount()
  vi.resetModules()
  const second = await launch()
  expect(screen.queryByRole('status')).toBeNull()
  second.unmount()
  vi.resetModules()
  answer(release('99.0.1'), release('99.0.0'))
  await launch()
  expect(screen.getByText(/^Companion 99\.0\.1/)).toBeTruthy()
})

it('tries again each hour while offline, then daily', async () => {
  vi.useFakeTimers()
  fetchReleases.mockRejectedValue(new TypeError())
  await launch()
  expect(screen.queryByRole('status')).toBeNull()
  answer()
  const hours = (n: number) =>
    act(() => vi.advanceTimersByTimeAsync(n * 3_600_000))
  await hours(1)
  expect(fetchReleases).toHaveBeenCalledTimes(2)
  await hours(23)
  expect(fetchReleases).toHaveBeenCalledTimes(2)
  await hours(1)
  expect(fetchReleases).toHaveBeenCalledTimes(3)
})

it('checks only on request once automatic checks are off', async () => {
  answer()
  const { unmount } = await launch('/settings')
  expect(screen.getByText(`Version ${__VERSION__} is the latest.`)).toBeTruthy()
  fireEvent.click(
    screen.getByRole('switch', { name: 'Check for updates automatically' })
  )
  unmount()
  vi.resetModules()
  fetchReleases.mockReset().mockResolvedValue(new Response('', { status: 403 }))
  await launch('/settings')
  expect(fetchReleases).not.toHaveBeenCalled()
  const check = screen.getByRole('button', { name: 'Check for updates' })
  await act(async () => void fireEvent.click(check))
  expect(screen.getByText(/^Couldn’t check for updates/)).toBeTruthy()
  answer(release('99.0.0'))
  await act(async () => void fireEvent.click(check))
  expect(screen.getByText(/^Companion 99\.0\.0/)).toBeTruthy()
  expect(href('Download')).toBe('https://github.com/download/99.0.0.exe')
})
