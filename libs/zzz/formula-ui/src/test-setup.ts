import '../../../../tools/testing/dom'
import '../../../../tools/testing/localeFetch'
import { cleanup, configure } from '@testing-library/react'
import { i18n } from '@zenless-companion/zzz/i18n'
import { afterAll, afterEach, vi } from 'vitest'
import { resetTeamSheets } from './teamSheets'

// A first render waits for sheet imports and translations, then renders the
// whole sheet again. On a busy CI worker that outlasts the default 1s wait.
// Keep the test timeout longer, so a failed wait reports its own error.
configure({ asyncUtilTimeout: 10_000 })
// Sheets that a file loads in `beforeAll` took over 10s, the default limit, next
// to the other suites (#679), against under 3s without them.
vi.setConfig({ testTimeout: 20_000, hookTimeout: 30_000 })

// With `isolate: false`, @testing-library/react only auto-registers cleanup for
// the first test file in each worker, so register it for every file here.
afterEach(cleanup)

// Dynamic namespaces loaded per test file or via loadTeamSheets(). Keep static
// module-level bundles (ui, header, common, equipment, *Names_gen, etc.) intact.
const DYNAMIC_NS = /^(char|wengine|disc|bangboo)_|^sheet$|^tooltips_gen$/

function resetDynamicLocales() {
  if (Array.isArray(i18n.options.ns)) {
    i18n.options.ns = i18n.options.ns.filter((ns) => !DYNAMIC_NS.test(ns))
  }
  const connector = i18n.services.backendConnector as
    | { state?: Record<string, number> }
    | undefined
  for (const lng of Object.keys(i18n.store.data)) {
    const namespaces = i18n.store.data[lng]
    if (!namespaces) continue
    for (const ns of Object.keys(namespaces)) {
      if (!DYNAMIC_NS.test(ns)) continue
      i18n.removeResourceBundle(lng, ns)
      if (connector?.state) delete connector.state[`${lng}|${ns}`]
    }
  }
  if (connector?.state) {
    for (const key of Object.keys(connector.state)) {
      const ns = key.slice(key.indexOf('|') + 1)
      if (DYNAMIC_NS.test(ns)) delete connector.state[key]
    }
  }
}

afterAll(async () => {
  resetTeamSheets()
  resetDynamicLocales()
  if (i18n.language !== 'en') await i18n.changeLanguage('en')
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})
