import { isLoadError } from '@zenless-companion/common/util'
import type { ZzzDatabase } from '@zenless-companion/zzz/db'
import {
  downloadDatabase,
  downloadStoredEntries,
  useDatabaseContext,
  useOutdated,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Notice } from '@zenless-companion/zzz/kit/notice'
import { demoMode } from '@zenless-companion/zzz/util'
import { DownloadIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ReloadButton } from './ReloadButton'

/**
 * Shown in place of a page or of the whole app. Another file may be the one
 * that is missing, so only use code and translations loaded at startup.
 */
export function ErrorMessage({ error }: { error?: unknown }) {
  const { t } = useTranslation('ui')
  // Outside the provider there is no open database.
  const database: ZzzDatabase | undefined = useDatabaseContext().database
  const outdated = useOutdated()
  let text = 'error.unexpected'
  // With an open database, OutdatedMessage tells the player instead.
  if (outdated && !database) text = 'error.newerData'
  else if (isLoadError(error)) text = 'error.load'
  const download = () => {
    if (database)
      try {
        downloadDatabase(database)
        return
      } catch (error) {
        console.error(error)
      }
    downloadStoredEntries()
  }
  return (
    <Notice tone="error" className="max-w-3xl">
      <p>{t(text)}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <ReloadButton />
        {demoMode ? (
          <Button asChild variant="outline">
            <a href="./">{t('header:demo.exit')}</a>
          </Button>
        ) : (
          <Button
            variant="outline"
            className="max-md:min-h-11"
            onClick={download}
          >
            <DownloadIcon aria-hidden />
            {t('error.download')}
          </Button>
        )}
      </div>
    </Notice>
  )
}
