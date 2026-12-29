import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from '@zenless-companion/zzz/kit/dialog'
import { cn } from 'cn'
import { XIcon } from 'lucide-react'
import {
  type ReactNode,
  Suspense,
  useContext,
  useEffect,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { GearMoveContext, GearMoveProvider } from '../GearMove'

export function CharacterEditorDialog({
  characterKey,
  onClose,
  children,
}: {
  characterKey: CharacterKey
  onClose: () => void
  children: ReactNode
}) {
  const { t } = useTranslation(['ui', 'charNames_gen'])
  const title = t('editCharacter', { name: t(`charNames_gen:${characterKey}`) })
  // The page below can still show a message, which nobody can reach now.
  const dismissBelow = useContext(GearMoveContext)?.dismiss
  useEffect(() => dismissBelow?.(), [dismissBelow])
  return (
    <CharacterDialog title={title} onClose={onClose} compact>
      <GearMoveProvider agent={characterKey}>
        <Suspense
          fallback={
            // Marked so that the app may still reload if the editor is missing.
            <p role="status" data-loading-dialog className="p-4">
              {t('loadingCharacterEditor')}
            </p>
          }
        >
          {children}
        </Suspense>
      </GearMoveProvider>
    </CharacterDialog>
  )
}

export function CharacterDialog({
  title,
  onClose,
  compact = false,
  children,
}: {
  title?: string
  onClose: () => void
  /** Only as large as the content, where the window isn't narrow. */
  compact?: boolean
  children: ReactNode
}) {
  const { t } = useTranslation('ui')
  const [opener] = useState(() => document.activeElement)
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        showCloseButton={false}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (opener instanceof HTMLElement && opener.isConnected)
            opener.focus()
        }}
        className={cn(
          'flex h-dvh max-w-full flex-col gap-0 rounded-none p-0 sm:rounded-lg',
          compact
            ? 'sm:h-auto sm:max-h-[calc(100dvh-3rem)] sm:max-w-[min(48rem,calc(100%-3rem))]'
            : 'sm:h-[calc(100dvh-3rem)] sm:max-w-[min(76rem,calc(100%-3rem))]'
        )}
      >
        <div className="flex shrink-0 items-center gap-2 pt-3 pr-3 pb-1 pl-4 md:pl-6">
          <DialogTitle className="font-display font-normal text-3xl text-heading leading-tight [overflow-wrap:anywhere]">
            {title ?? t('selectCharacter')}
          </DialogTitle>
          <Button
            variant="ghost"
            aria-label={t('close')}
            onClick={onClose}
            className="ml-auto size-11"
          >
            <XIcon />
          </Button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-auto">
          {children}
        </div>
      </DialogContent>
    </Dialog>
  )
}
