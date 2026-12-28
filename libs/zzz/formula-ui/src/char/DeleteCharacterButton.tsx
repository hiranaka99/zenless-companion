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
import { Trash2Icon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

export function DeleteCharacterButton({
  characterKey,
  disabled,
}: {
  characterKey: CharacterKey
  disabled?: boolean
}) {
  const { t } = useTranslation(['page_characters', 'charNames_gen'])
  const { database } = useDatabaseContext()
  const savedBuilds = useSavedBuilds(characterKey).length
  const navigate = useNavigate()

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          disabled={disabled}
          variant="ghost"
          className="h-11 text-muted-foreground"
        >
          <Trash2Icon className="text-destructive" />
          {t('characterEditor.delete')}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent
        // Above what is left of the MUI dialogs, which would close as well.
        className="z-[1500]"
        onKeyDown={(event) => event.key === 'Escape' && event.stopPropagation()}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t('characterEditor.deleteTitle', {
              name: t(characterKey, { ns: 'charNames_gen' }),
            })}
          </AlertDialogTitle>
          <AlertDialogDescription>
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
              database.chars.remove(characterKey)
              navigate('/characters', {
                replace: true,
                state: { focusAddCharacter: true },
              })
            }}
          >
            <Trash2Icon />
            {t('characterEditor.confirmDelete')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
