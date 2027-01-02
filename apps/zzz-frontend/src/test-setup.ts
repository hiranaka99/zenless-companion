import '../../../tools/testing/dom'
import '../../../tools/testing/localeFetch'
import { act, cleanup, configure } from '@testing-library/react'
import { afterAll, afterEach, vi } from 'vitest'

afterEach(() => vi.unstubAllGlobals())

// Testing Library's automatic hooks register only on the first import in a
// shared worker. Each file needs cleanup and React's act environment.
if (typeof window !== 'undefined') {
  // jsdom shares one interval between focus updates and animation frames.
  // Restoring real timers after a focus change can leave that interval pointing
  // at a discarded fake clock, stalling every later Search in this worker.
  window.requestAnimationFrame = (callback) =>
    window.setTimeout(() => callback(performance.now()), 16)
  window.cancelAnimationFrame = (handle) => window.clearTimeout(handle)
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  afterEach(cleanup)
  afterAll(async () => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    await act(async () => vi.dynamicImportSettled())
    localStorage.clear()
    sessionStorage.clear()
    history.replaceState(null, '', '/')
    // Some specs mock shared imports or simulate an outdated tab. Give the
    // next file fresh module state while reusing the process and jsdom.
    vi.resetModules()
  })
}

// Whatever loads first imports its page cold, which takes seconds on a busy CI
// worker. Keep `testTimeout` in vite.config.mts longer than this and the 60s
// waits of the Agent editor, so a failed wait reports its own error.
configure({ asyncUtilTimeout: 20_000 })
