import type { BuildGear, BuildSearch } from '@zenless-companion/zzz/db'
import {
  useCharacterContext,
  useDatabaseContext,
  useOutdated,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@zenless-companion/zzz/kit/dialog'
import { Input } from '@zenless-companion/zzz/kit/input'
import { Label } from '@zenless-companion/zzz/kit/label'
import { type ReactNode, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Notice } from './Notice'
import { StatusToast } from './StatusToast'
import { freeBuildName, maxBuildNameLength } from './savedBuildName'
import { useDialogFocus } from './useDialogFocus'

/** `onSave` says whether it saved the name. It throws if the storage is full. */
export function BuildNameDialog({
  title,
  name: initial,
  onSave,
  onClose,
}: {
  title: string
  name: string
  onSave: (name: string) => boolean
  onClose: () => void
}) {
  const { t } = useTranslation('page_optimize')
  const outdated = useOutdated()
  const inputId = useId()
  const input = useRef<HTMLInputElement>(null)
  const focus = useDialogFocus(input)
  const [name, setName] = useState(initial)
  const [failed, setFailed] = useState(false)
  const trimmed = name.trim()
  function save() {
    let saved = false
    try {
      saved = onSave(trimmed)
    } catch {
      // Storage can be full.
    }
    if (saved) onClose()
    else setFailed(true)
  }
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent
        aria-describedby={undefined}
        showCloseButton={false}
        {...focus}
      >
        <DialogTitle className="font-display font-normal text-3xl text-heading leading-tight [overflow-wrap:anywhere]">
          {title}
        </DialogTitle>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (trimmed) save()
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor={inputId}>{t('saveBuild.name')}</Label>
            <Input
              ref={input}
              id={inputId}
              value={name}
              maxLength={maxBuildNameLength}
              autoComplete="off"
              onChange={(event) => setName(event.target.value)}
              onFocus={(event) => event.target.select()}
              className="h-11 md:h-10"
            />
          </div>
          {failed && !outdated && <Notice>{t('saveBuild.failed')}</Notice>}
          <DialogFooter className="flex-row justify-end">
            <Button
              type="button"
              variant="ghost"
              className="h-11 md:h-10"
              onClick={onClose}
            >
              {t('cancel')}
            </Button>
            <Button type="submit" className="h-11 md:h-10" disabled={!trimmed}>
              {t('saveBuild.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** A button that saves a build of the current Agent under a name. */
export function SaveBuild({
  gear,
  search,
  suggestion,
  button,
}: {
  gear: BuildGear
  /** The search that found it. */
  search?: BuildSearch
  suggestion: string
  button: (open: () => void) => ReactNode
}) {
  const { t } = useTranslation('page_optimize')
  const { database } = useDatabaseContext()
  const agent = useCharacterContext()!.key
  const [suggested, setSuggested] = useState<string>()
  const [savedAs, setSavedAs] = useState<string>()
  return (
    <>
      {button(() => {
        const used = database.generatedBuildList.savedBuilds(agent)
        setSuggested(
          freeBuildName(
            suggestion,
            used.map(({ name }) => name)
          )
        )
      })}
      {suggested !== undefined && (
        <BuildNameDialog
          title={t('saveBuild.title')}
          name={suggested}
          onClose={() => setSuggested(undefined)}
          onSave={(name) => {
            const saved = database.generatedBuildList.saveBuild({
              agent,
              name,
              gear,
              search,
            })
            if (saved) setSavedAs(name)
            return saved
          }}
        />
      )}
      {savedAs !== undefined && (
        <StatusToast key={savedAs} onDone={() => setSavedAs(undefined)}>
          {t('saveBuild.saved', { name: savedAs })}
        </StatusToast>
      )}
    </>
  )
}
