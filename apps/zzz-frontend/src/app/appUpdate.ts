import { useSyncExternalStore } from 'react'

declare const __VERSION__: string

const day = 86_400_000
const manualKey = 'zzzUpdateManual'
const dismissedKey = 'zzzUpdateDismissed'

type Update = { version: string; download: string; notes: string }
type GitHubRelease = {
  tag_name: string
  html_url: string
  draft: boolean
  prerelease: boolean
  assets: { name: string; browser_download_url: string }[]
}
type State = {
  /** Undefined until a check succeeds. Null if this is the newest version. */
  update?: Update | null
  automatic: boolean
  dismissed: string | null
}

let state: State = {
  automatic: localStorage.getItem(manualKey) === null,
  dismissed: localStorage.getItem(dismissedKey),
}
const listeners = new Set<() => void>()
function publish(change: Partial<State>) {
  state = { ...state, ...change }
  for (const notify of listeners) notify()
}
function subscribe(notify: () => void) {
  listeners.add(notify)
  return () => listeners.delete(notify)
}

export function useAppUpdate() {
  return useSyncExternalStore(subscribe, () => state)
}

/** Keeps the choice for this session if the storage is full. */
function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {}
}

export function setAutomatic(automatic: boolean) {
  if (automatic) localStorage.removeItem(manualKey)
  else save(manualKey, '1')
  publish({ automatic })
}

export function dismissUpdate(version: string) {
  save(dismissedKey, version)
  publish({ dismissed: version })
}

function compareVersions(a: string, b: string) {
  const other = b.split('.').map(Number)
  const parts = a.split('.').map((part, i) => Number(part) - other[i])
  return parts.find((difference) => difference) ?? 0
}

/** A withdrawn release stays on GitHub without its download, so skip those. */
function newestUpdate(releases: GitHubRelease[]): Update | null {
  let newest: Update | null = null
  for (const release of releases) {
    const version = /^v(\d+\.\d+\.\d+)$/.exec(release.tag_name)?.[1]
    const exe = release.assets.find(({ name }) =>
      name.endsWith('-windows-x64.exe')
    )
    if (!version || !exe || release.draft || release.prerelease) continue
    if (compareVersions(version, newest?.version ?? __VERSION__) > 0)
      newest = {
        version,
        download: exe.browser_download_url,
        notes: release.html_url,
      }
  }
  return newest
}

let checkedAt = 0
let request: Promise<void> | undefined

/** Rejects if GitHub can't be reached. The last answer stays. */
export function checkForUpdate() {
  request ??= (async () => {
    // The setting ends in `releases/tags/`.
    const url = new URL(
      '../../releases?per_page=20',
      process.env['NX_URL_GITHUB_API_GO_RELEASES']
    )
    const response = await fetch(url, { signal: AbortSignal.timeout(15_000) })
    if (!response.ok) throw new Error(response.statusText)
    publish({ update: newestUpdate(await response.json()) })
    checkedAt = Date.now()
  })().finally(() => {
    request = undefined
  })
  return request
}

/** Checks now and then daily. Offline, it tries again each hour. */
export function checkDaily() {
  const check = () => {
    // Nobody asked for this check, so a failure isn't worth a message.
    if (Date.now() - checkedAt >= day) checkForUpdate().catch(() => {})
  }
  check()
  const timer = window.setInterval(check, day / 24)
  return () => window.clearInterval(timer)
}
