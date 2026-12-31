import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

// The build decides which inventory it accepts. Test builds must refuse a real
// capture and the real build must refuse test inventory.
it.each([
  ['real', 'https://managed.invalid', true],
  ['installed', 'https://synthetic.invalid', false],
  ['synthetic', 'https://synthetic.invalid', false],
])('binds the %s build to %s', async (mode, origin, realCapture) => {
  vi.stubGlobal('__COMPANION_GAME_SYNC__', mode)
  vi.stubGlobal('__TAURI_INTERNALS__', {
    invoke: vi.fn().mockResolvedValue([false, 3, null]),
  })
  const { useInventorySource } = await import('./managedInventory.js')
  const { result } = renderHook(() => useInventorySource())
  await waitFor(() =>
    expect(result.current).toMatchObject({
      kind: 'managed',
      session: '3',
      transport: { origin, realCapture },
    })
  )
})
