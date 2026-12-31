import type { ZzzDatabase } from '@zenless-companion/zzz/db'

/** Tells the Windows app whether a file was saved. A browser shows its own. */
export const saveEvent = 'zzz-save'

type DesktopWindow = typeof window & {
  __TAURI_INTERNALS__: {
    invoke(
      command: 'save_json',
      args: { name: string; json: string }
    ): Promise<boolean>
  }
}

/** Asks where to save. The Windows app has no list of downloads. */
async function saveAs(name: string, json: string) {
  const report = (detail: boolean) =>
    window.dispatchEvent(new CustomEvent(saveEvent, { detail }))
  try {
    const { invoke } = (window as DesktopWindow).__TAURI_INTERNALS__
    if (await invoke('save_json', { name, json })) report(true)
  } catch {
    report(false)
  }
}

export function downloadJSON(name: string, json: string) {
  const date = new Date()
  const dateStr = date
    .toISOString()
    .split('.')[0]
    .replace('T', '_')
    .replaceAll(':', '-')
  const filename = `${name.trim().replaceAll(' ', '_')}_${dateStr}.json`
  if ('__COMPANION_GAME_SYNC__' in window) {
    void saveAs(filename, json)
    return
  }
  const blob = new Blob([json], {
    type: 'application/json;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.download = filename
  a.href = url
  try {
    document.body.appendChild(a)
    a.click()
  } finally {
    a.remove()
    // Let the browser start reading the download before releasing the URL.
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
  }
}

export function downloadDatabase(database: ZzzDatabase) {
  downloadJSON(
    database.dbMeta.get().name,
    JSON.stringify(database.exportZOOD())
  )
}

// Other sites can share this origin's storage. The language is the one entry
// without this app's prefix: i18next writes it.
const isStoredEntry = (key: string) =>
  /^zzz(_|LiveImport)/.test(key) || key === 'i18nextLng'

/** Saves the stored entries of all slots as they are, without opening them. */
export function downloadStoredEntries() {
  const entries = Object.entries(localStorage).filter(([key]) =>
    isStoredEntry(key)
  )
  downloadJSON(
    'Zenless Companion stored data',
    JSON.stringify(Object.fromEntries(entries))
  )
}
