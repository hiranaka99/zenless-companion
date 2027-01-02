import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import {
  DBLocalStorage,
  SandboxStorage,
} from '@zenless-companion/common/database'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import {
  DatabaseProvider,
  LiveImportProvider,
} from '@zenless-companion/zzz/db-ui'
import { i18n, registerEnglish } from '@zenless-companion/zzz/i18n'
import { DatabaseSettings } from '@zenless-companion/zzz/ui/settings'
import '@zenless-companion/zzz/i18n/inventory'
import { I18nextProvider } from 'react-i18next'
import { expect, vi } from 'vitest'
import page_settings from '../../../../libs/zzz/localization/assets/locales/en/page_settings.json'
import { stubFetcher } from './liveImportFetcher'

registerEnglish({ page_settings })

export { i18n }

export function settings() {
  return render(
    <I18nextProvider i18n={i18n}>
      <DatabaseProvider>
        <LiveImportProvider>
          <DatabaseSettings />
        </LiveImportProvider>
      </DatabaseProvider>
    </I18nextProvider>
  )
}

export const slotRow = (slot: number) =>
  within(screen.getByRole('group', { name: `Slot ${slot}` }))

export const disc = {
  setKey: 'FangedMetal',
  rarity: 'S',
  level: 0,
  slotKey: '1',
  mainStatKey: 'hp',
  substats: [] as [],
  location: '',
  lock: false,
  trash: false,
} as const

/** Opens a file with one disc, or with what `fill` adds. */
export async function openUpload(
  slot: number,
  fill = (source: ZzzDatabase): unknown => source.discs.new(disc)
) {
  fireEvent.click(screen.getAllByText('Upload')[slot - 1])
  await screen.findByRole('textbox', { name: 'Or paste its text' })
  const source = new ZzzDatabase(1, new SandboxStorage())
  source.dbMeta.set({ name: 'Uploaded' })
  fill(source)
  fireEvent.change(document.querySelector('input[type=file]')!, {
    target: {
      files: [new File([JSON.stringify(source.exportZOOD())], 'import.json')],
    },
  })
  const button = screen.getByText('Update database').closest('button')!
  await waitFor(() => expect(button.disabled).toBe(false))
  return button
}

/** Makes writes of this entry throw. */
export function rejectWrites(
  rejected: string,
  error: Error = new DOMException('Storage full', 'QuotaExceededError')
) {
  const { setItem } = Storage.prototype
  return vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
    this: Storage,
    key,
    value
  ) {
    if (key === rejected) throw error
    setItem.call(this, key, value)
  })
}

// The storage event can arrive before or after the save notices the change.
export function changeRevision(event = true) {
  localStorage.setItem('zzz_databaseRevision', 'other')
  if (event) otherTabEvent('zzz_databaseRevision')
}

export function otherTabEvent(key: string) {
  act(() => {
    window.dispatchEvent(new StorageEvent('storage', { key }))
  })
}

export function savedSlot(slot: 1 | 2) {
  return new ZzzDatabase(
    slot,
    String(slot) === (localStorage.getItem('zzz_dbIndex') ?? '1')
      ? new DBLocalStorage(localStorage)
      : new SandboxStorage(ZzzDatabase.loadBackup(slot))
  )
}

export function stubLiveImport({ enabled }: { enabled: boolean }) {
  stubFetcher()
  if (enabled) localStorage.setItem('zzzLiveImportEnabled', 'true')
}

export const linked = (slot: number) =>
  JSON.stringify({
    slot,
    accountId: 'europe:1',
    runId: 'run',
    captureSession: 1,
    seq: 1,
    ids: {},
  })
