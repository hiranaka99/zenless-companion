import { saveEvent } from '@zenless-companion/zzz/db-ui'
import { lazy, Suspense, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

const NoticeSnackbar = lazy(async () => ({
  default: (await import('@zenless-companion/zzz/ui/components'))
    .NoticeSnackbar,
}))

/** Says how a download ended in the Windows app. A browser shows its own. */
export function DownloadNotice() {
  const { t } = useTranslation('ui')
  const [result, setResult] = useState<{ id: number; saved: boolean }>()
  useEffect(() => {
    const show = (event: Event) => {
      const saved = (event as CustomEvent<boolean>).detail
      setResult((last) => ({ id: (last?.id ?? 0) + 1, saved }))
    }
    window.addEventListener(saveEvent, show)
    return () => window.removeEventListener(saveEvent, show)
  }, [])
  if (!result) return null
  const { id, saved } = result
  return (
    <Suspense>
      <NoticeSnackbar
        key={id}
        severity={saved ? 'success' : 'error'}
        autoHideDuration={saved ? 6000 : null}
        onClose={() => setResult(undefined)}
      >
        {t(saved ? 'download.saved' : 'download.failed')}
      </NoticeSnackbar>
    </Suspense>
  )
}
