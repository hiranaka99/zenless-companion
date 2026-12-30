import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  useDatabaseContext,
  useSavedBuilds,
} from '@zenless-companion/zzz/db-ui'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@zenless-companion/zzz/kit/alert-dialog'
import { Button } from '@zenless-companion/zzz/kit/button'
import { cn } from 'cn'
import { Trash2Icon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

export function DeleteCharacterButton({
  characterKey,
  disabled,
  onDeleted,
  className,
}: {
  characterKey: CharacterKey
  disabled?: boolean
  /** To say so on the page that follows. */
  onDeleted?: () => void
  className?: string
}) {
  const { t } = useTranslation(['page_characters', 'charNames_gen'])
  const { database } = useDatabaseContext()
  const savedBuilds = useSavedBuilds(characterKey).length
  const navigate = useNavigate()

  return (
    // The key closes the question when Live Import locks the inventory.
    <AlertDialog key={String(disabled)}>
      <AlertDialogTrigger asChild>
        <Button
          disabled={disabled}
          variant="ghost"
          className={cn('h-11 text-muted-foreground md:h-10', className)}
        >
          <Trash2Icon />
          {t('characterEditor.delete')}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="font-display font-normal text-3xl text-heading leading-tight">
            {t('characterEditor.deleteTitle', {
              name: t(characterKey, { ns: 'charNames_gen' }),
            })}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-[0.9375rem]">
            {t('characterEditor.deleteDescription')}
            {!!savedBuilds &&
              ` ${t('characterEditor.deleteSavedBuilds', { count: savedBuilds })}`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11 md:h-9">
            {t('characterEditor.cancel')}
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            className="h-11 md:h-9"
            onClick={() => {
              if (database.chars.remove(characterKey)) onDeleted?.()
              navigate('/characters', {
                replace: true,
                state: { focusAddCharacter: true },
              })
            }}
          >
            {t('characterEditor.confirmDelete')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
