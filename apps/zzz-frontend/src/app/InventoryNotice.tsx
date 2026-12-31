import {
  useFollowsGameSync,
  useLiveImportStatus,
} from '@zenless-companion/zzz/db-ui'
import { Notice } from '@zenless-companion/zzz/kit/notice'
import { useTranslation } from 'react-i18next'

export function InventoryNotice() {
  const { t } = useTranslation('ui')
  const managed = useFollowsGameSync()
  const status = useLiveImportStatus()
  if (managed && status !== 'live')
    return (
      <Notice tone="warning" className="mb-6">
        {t(
          status === 'outOfDate'
            ? 'liveImport.gameSyncStale'
            : 'liveImport.gameSyncWaiting'
        )}
      </Notice>
    )
  return (
    <Notice role="note" className="mb-6">
      {t(managed ? 'liveImport.gameSyncLocked' : 'liveImport.lockedInventory')}
    </Notice>
  )
}
