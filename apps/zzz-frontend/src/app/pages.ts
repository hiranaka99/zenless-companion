import { loadBackupCodec } from '@zenless-companion/common/util'
import { pageShown } from '@zenless-companion/zzz/util'
import { type ComponentType, createElement, lazy, useEffect } from 'react'
import { loadSettingsPage } from './inventorySource'

// React.lazy and speculative navigation share the browser's module cache.
const imports = {
  '/': () => import('@zenless-companion/zzz/page-home'),
  '/characters': () => import('@zenless-companion/zzz/page-characters'),
  '/discs': () => import('@zenless-companion/zzz/page-discs'),
  '/items': () => import('@zenless-companion/zzz/page-inventory'),
  '/bangboo': () => import('@zenless-companion/zzz/page-inventory'),
  '/endgame': () => import('@zenless-companion/zzz/page-squads/endgame'),
  '/mcp-preview': () => import('./mcp/PreviewPage.js'),
  '/optimize': () => import('@zenless-companion/zzz/page-optimize'),
  '/plan': () => import('@zenless-companion/zzz/page-plan'),
  '/pulls': () => import('@zenless-companion/zzz/page-pulls'),
  '/settings': async () => {
    const [page] = await Promise.all([loadSettingsPage(), loadBackupCodec()])
    return page
  },
  '/simulate': () => import('@zenless-companion/zzz/page-squads/simulate'),
  '/squads': () => import('@zenless-companion/zzz/page-squads'),
  '/wengines': () => import('@zenless-companion/zzz/page-wengines'),
}

export function lazyPage(path: keyof typeof imports) {
  const load = imports[path] as unknown as () => Promise<{
    default: ComponentType
  }>
  const create = () =>
    lazy(() =>
      load().catch((error) => {
        failedPages.add(renew)
        throw error
      })
    )
  const renew = () => {
    Page = create()
  }
  let Page = create()
  return () => {
    // Runs once the import has resolved: until then, the component suspends.
    useEffect(() => pageShown(path), [])
    return createElement(Page)
  }
}

// React.lazy keeps a failed import for good. Replace it only once its error is
// shown: React renders the page again before that, and would import in a loop.
const failedPages = new Set<() => void>()
export function renewFailedPages() {
  for (const renew of failedPages) renew()
  failedPages.clear()
}

/** The page of an address, such as `/characters` of `/characters/Anby`. */
export function pageOf(path: string) {
  return path.match(/^\/[^/?#]*/)?.[0] ?? '/'
}

export function prefetchRoute(path: string) {
  const route = pageOf(path)
  if (!Object.hasOwn(imports, route)) return
  // A speculative failure shouldn't break the current page. Navigation
  // still goes through React.lazy and handles import failures normally.
  void imports[route as keyof typeof imports]().catch(() => {})
}
