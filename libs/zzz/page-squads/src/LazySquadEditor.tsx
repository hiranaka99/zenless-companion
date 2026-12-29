import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@zenless-companion/zzz/kit/dialog'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { type ComponentProps, lazy, type RefObject, Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { useReturnFocus } from './useReturnFocus'

const Editor = lazy(() =>
  import('./SquadEditor.js').then(({ SquadEditorContent }) => ({
    default: SquadEditorContent,
  }))
)

/** Keep the dialog dismissible and restore focus even during a cold load. */
export function SquadEditor({
  fallbackFocus,
  ...props
}: ComponentProps<typeof Editor> & {
  fallbackFocus?: RefObject<HTMLElement | null>
}) {
  const returnFocus = useReturnFocus(fallbackFocus)
  return (
    <Dialog open onOpenChange={(open) => !open && props.onClose()}>
      <DialogContent
        onCloseAutoFocus={returnFocus}
        className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)] bg-card p-4 sm:max-w-3xl sm:p-6"
      >
        <Suspense fallback={<LoadingEditor />}>
          <Editor {...props} />
        </Suspense>
      </DialogContent>
    </Dialog>
  )
}

function LoadingEditor() {
  const { t } = useTranslation('page_squads')
  return (
    <>
      <DialogHeader className="text-left">
        <DialogTitle>{t('editor.loading')}</DialogTitle>
        <DialogDescription>{t('editor.description')}</DialogDescription>
      </DialogHeader>
      <div
        role="status"
        aria-label={t('editor.loading')}
        data-loading-dialog
        className="grid gap-4 overflow-hidden sm:grid-cols-2"
      >
        <Skeleton className="h-11" />
        <Skeleton className="h-11" />
        <Skeleton className="col-span-full h-64" />
        <Skeleton className="col-span-full h-10 w-32 justify-self-end" />
      </div>
    </>
  )
}
