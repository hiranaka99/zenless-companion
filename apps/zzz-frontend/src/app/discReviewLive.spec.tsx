import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { createTestSandboxStorage } from '@zenless-companion/common/database'
import { type LiveSnapshot, ZzzDatabase } from '@zenless-companion/zzz/db'
import gap from '@zenless-companion/zzz/db/liveImport/examples/06-interrupted-capture-and-resync.json'
import {
  LiveImportProvider,
  loadLiveImportClient,
} from '@zenless-companion/zzz/db-ui'
import PageDiscs from '@zenless-companion/zzz/page-discs'
import { onTestFinished, vi } from 'vitest'
import { i18n, page } from './inventoryTestUtils'
import { Fetcher, login, stubFetcher } from './liveImportFetcher'

async function linkedInventory() {
  stubFetcher()
  await loadLiveImportClient()
  localStorage.setItem('zzzLiveImportEnabled', 'true')
  onTestFinished(() => localStorage.removeItem('zzzLiveImportEnabled'))
  const db = new ZzzDatabase(1, createTestSandboxStorage())
  const baseline = login.at(-1) as LiveSnapshot
  const review = db.liveImport.preview(baseline, 'auto')
  if (typeof review === 'string') throw Error(review)
  expect(db.liveImport.apply(baseline, review)).toBe('applied')
  return { db, baseline }
}

it('keeps the Farming guide available while waiting for login, drops or a fresh inventory', async () => {
  const { db, baseline } = await linkedInventory()
  db.discFarming.set({ manual: ['Ellen'] })
  render(
    page(
      db,
      <LiveImportProvider>
        <PageDiscs />
      </LiveImportProvider>,
      i18n,
      '/discs?view=farming'
    )
  )
  const socket = Fetcher.sockets[0]
  act(() => socket.emit(...login.slice(0, 3)))
  expect(await screen.findByText(/Log in to ZZZ/)).toBeTruthy()
  const guide = /In-game recommendations · Unranked/
  expect(await screen.findByText(guide)).toBeTruthy()
  vi.useFakeTimers()
  act(() => socket.emit(...login.slice(3, -1)))
  expect(screen.getByText(/Waiting for inventory/)).toBeTruthy()
  act(() => {
    vi.advanceTimersByTime(15_000)
  })
  expect(screen.getByText(/Return to the login screen/)).toBeTruthy()
  vi.useRealTimers()
  act(() => socket.emit(baseline))
  expect(screen.queryByText(/Return to the login screen/)).toBeNull()
  expect(screen.getByText(/Live Import connected/)).toBeTruthy()
  expect(screen.getByText(guide)).toBeTruthy()
  expect(screen.queryByRole('article')).toBeNull()
  act(() => socket.emit(gap.steps[3].message))
  expect(screen.getByText(/out of date.*Live Import in Settings/i)).toBeTruthy()
  expect(screen.getByText(guide)).toBeTruthy()
})

function buttons(row: HTMLElement) {
  return within(row)
    .getAllByRole('button')
    .map((button) => button.title)
}

it('follows individual game marks and upgrades in Review through a disconnect and ID reuse', async () => {
  const { db, baseline } = await linkedInventory()
  const translations = i18n.cloneInstance({ forkResourceStore: true })
  translations.addResource('en', 'disc', 'review.locked', 'Game lock confirmed')
  render(
    page(
      db,
      <LiveImportProvider>
        <PageDiscs />
      </LiveImportProvider>,
      translations,
      '/discs?view=review'
    )
  )
  const socket = Fetcher.sockets[0]
  act(() => socket.emit(...login))
  expect(await screen.findByText(/Live Import connected/)).toBeTruthy()
  expect(screen.queryByRole('article')).toBeNull()

  const first = {
    ...baseline.discs.find((disc) => disc.id === 'disc:103')!,
    id: 'disc:201',
  }
  const twin = { ...first, id: 'disc:202' }
  const { runId, captureSession, account } = baseline
  function delta(seq: number, discs: object) {
    act(() =>
      Fetcher.sockets.at(-1)!.emit({
        protocolVersion: 1,
        type: 'delta',
        runId,
        captureSession,
        account,
        baseSeq: seq - 1,
        seq,
        discs,
      })
    )
  }
  delta(2, { upsert: [first] })
  const row = screen.getByRole('article')
  expect(row.textContent).toMatch(/Lock unknown.*Discard status unknown/)
  const filter = screen.getByRole('combobox', { name: 'Show discs' })
  act(() => filter.focus())
  delta(3, { upsert: [{ ...first, lock: false }] })
  expect(row.textContent).toContain('Unlocked')
  delta(4, { upsert: [twin] })
  expect(document.activeElement).toBe(filter)
  const other = screen.getAllByRole('article').find((item) => item !== row)!
  expect(other.textContent).toContain('Lock unknown')
  delta(5, {
    upsert: [
      { ...first, lock: true },
      { ...twin, trash: true },
    ],
  })
  expect(other.textContent).toContain('Marked for discard')
  expect(row.textContent).toContain('Game lock confirmed')
  expect(buttons(row)).toEqual(['Dismiss'])
  expect(
    db.discs.values.find((disc) => db.liveImport.gameId(disc.id) === first.id)
      ?.lock
  ).toBe(true)
  // Same intermediate enhancement as the public upload/reconciliation fixture.
  const upgraded = {
    ...first,
    level: 3,
    substats: [...first.substats, { key: 'crit_dmg_', upgrades: 1 }],
  }
  delta(6, { upsert: [upgraded] })
  expect(row.textContent).toContain('Upgraded')
  expect(row.textContent).toContain('Game lock confirmed')
  act(() => socket.onclose?.({ code: 1006 }))
  expect(screen.getByText(/Disconnected.*last known/i)).toBeTruthy()
  expect(row.textContent).toContain('Game lock confirmed')
  fireEvent.focus(window)
  const latest = {
    ...baseline,
    seq: 6,
    discs: [...baseline.discs, upgraded, twin],
  }
  act(() => Fetcher.sockets[1].emit(...login.slice(0, -1), latest))
  expect(screen.getByText(/Live Import connected/)).toBeTruthy()
  expect(screen.getAllByRole('article')).toHaveLength(2)
  delta(7, {
    upsert: [
      { ...upgraded, lock: false },
      { ...twin, trash: false },
    ],
  })
  expect(row.textContent).toContain('Unlocked')
  expect(other.textContent).not.toMatch(/discard/i)
  delta(8, { remove: [first.id] })
  expect(screen.getAllByRole('article')).toEqual([other])
  delta(9, { upsert: [first] })
  const replacement = screen
    .getAllByRole('article')
    .find((item) => item !== other)!
  expect(replacement.textContent).toContain('New')
  expect(replacement.textContent).toContain('Lock unknown')
  expect(buttons(replacement)).toEqual(['Dismiss'])
})
