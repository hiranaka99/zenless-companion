import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogTitle,
} from '@zenless-companion/zzz/kit/alert-dialog'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@zenless-companion/zzz/kit/dialog'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import {
  type ComponentProps,
  lazy,
  type RefObject,
  Suspense,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { keepRecovery } from './recovery'
import { focusSquad } from './squadFocus'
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
}: Omit<
  ComponentProps<typeof Editor>,
  'onDirtyChange' | 'query' | 'setQuery'
> & {
  fallbackFocus?: RefObject<HTMLElement | null>
}) {
  const { t } = useTranslation('page_squads')
  const { database } = useDatabaseContext()
  const [query, setQuery] = useState('')
  const [dirty, setDirty] = useState(false)
  const [discard, setDiscard] = useState(false)
  const saved = useRef<string | undefined>(undefined)
  const returnFocus = useReturnFocus(fallbackFocus)
  function close() {
    keepRecovery(database)
    props.onClose()
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          if (dirty) setDiscard(true)
          else close()
        }
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        onEscapeKeyDown={(event) => {
          if (!query) return
          event.preventDefault()
          setQuery('')
        }}
        onCloseAutoFocus={(event) => {
          if (saved.current && focusSquad(saved.current)) event.preventDefault()
          else returnFocus(event)
        }}
        className="h-[min(46rem,calc(100dvh-2rem))] grid-rows-[auto_minmax(0,1fr)] bg-card p-4 sm:max-w-3xl sm:p-6"
      >
        <Suspense fallback={<LoadingEditor />}>
          <Editor
            {...props}
            onClose={close}
            query={query}
            setQuery={setQuery}
            onDirtyChange={setDirty}
            onSaved={(id) => {
              saved.current = id
              props.onSaved?.(id)
            }}
          />
        </Suspense>
        <AlertDialog open={discard} onOpenChange={setDiscard}>
          <AlertDialogContent aria-describedby={undefined}>
            <AlertDialogTitle className="font-display font-normal text-3xl">
              {t('editor.discardTitle')}
            </AlertDialogTitle>
            <AlertDialogFooter>
              <AlertDialogCancel className="h-11 md:h-9">
                {t('editor.keepEditing')}
              </AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                className="h-11 md:h-9"
                onClick={close}
              >
                {t('editor.discard')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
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
