import {
  CopyNotSavedError,
  CopyUnreadableError,
  deleteData,
  deleteSlotCopy,
  isOutdated,
  isUntouched,
  openCopy,
  parseSlotCopyHeader,
  replaceWith,
  type ZzzDatabase,
} from '@zenless-companion/zzz/db'
import {
  useDatabaseContext,
  useSlotCopyHeader,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { HistoryIcon, Trash2Icon } from 'lucide-react'
import { type RefObject, useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { actionStyle } from './SettingsSection'
import { formatDate, useContents } from './useContents'

/**
 * Replaces a database, which saves a copy of it first. If only the copy can't
 * be saved, asks whether to go on without one. Undefined if the player doesn't.
 */
export async function replaceAfterCopying<T>(
  replace: (options: { withoutCopy: boolean }) => Promise<T>,
  question: string
) {
  try {
    return await replace({ withoutCopy: false })
  } catch (error) {
    if (!(error instanceof CopyNotSavedError)) throw error
    if (!window.confirm(question)) return undefined
    return replace({ withoutCopy: true })
  }
}

type SlotChange = 'restore' | 'delete'
/**
 * The last edit of each inactive slot that is still being saved. False if it
 * fails, which its row reports.
 */
export type PendingEdits = Map<number, Promise<boolean>>

/**
 * Restores a slot from its copy, or deletes what it holds. Use it above the
 * database rows, which remount when another tab swaps the slots.
 */
export function useSlotChanges(edits: RefObject<PendingEdits>) {
  const {
    databases,
    database: active,
    setDatabase,
    reloadDatabases,
  } = useDatabaseContext()
  const { t } = useTranslation('page_settings')
  const [state, setState] = useState<{
    index: number
    change: SlotChange
    status: 'saving' | 'refused'
  }>()
  // Report once the reloaded databases are on screen.
  useEffect(() => {
    if (state?.status !== 'refused') return
    setState(undefined)
    if (isOutdated()) return
    if (state.change === 'delete') {
      alert(t('DatabaseCard.deleteChanged'))
      return
    }
    const managed =
      databases[state.index].liveImport.accountId && active.liveImportEnabled()
    alert(
      t(managed ? 'DatabaseCard.copy.liveImport' : 'DatabaseCard.copy.changed')
    )
  }, [state, databases, active, t])
  /**
   * Shows the database that `save` returns. False if it was refused, and
   * undefined if the player doesn't want to go on.
   */
  const run = async (
    index: number,
    change: SlotChange,
    save: () => Promise<ZzzDatabase | false | undefined>
  ) => {
    setState({ index, change, status: 'saving' })
    // Edits that this tab finishes later would look like those of another tab.
    if ((await Promise.all(edits.current.values())).includes(false)) {
      setState(undefined)
      return
    }
    try {
      const next = await save()
      if (next) setDatabase(index, next)
      if (next !== false) {
        setState(undefined)
        return
      }
    } catch (error) {
      if (!isOutdated()) {
        setState(undefined)
        alert(
          t(
            error instanceof CopyUnreadableError
              ? 'DatabaseCard.copy.unreadable'
              : 'liveImport.failed'
          )
        )
        return
      }
    }
    // The save can notice another tab's change before its storage event.
    if (!active.isCurrent()) reloadDatabases()
    setState({ index, change, status: 'refused' })
  }
  /** `header` is that of the copy on the row. */
  const onRestore = (index: number, header: string) => {
    if (isOutdated()) return
    const database = databases[index]
    const { name } = database.dbMeta.get()
    const { accountId } = database.liveImport
    const question = [
      t(
        isUntouched(database)
          ? 'DatabaseCard.copy.confirmRestoreEmpty'
          : 'DatabaseCard.copy.confirmRestore',
        { name }
      ),
      accountId && t('DatabaseCard.copy.confirmUnlink', { account: accountId }),
    ]
    if (!window.confirm(question.filter(Boolean).join(' '))) return
    run(index, 'restore', async () => {
      const next = await openCopy(database, header)
      if (!next) return false
      const saved = await replaceAfterCopying(
        (options) => replaceWith(database, next, active, options),
        t('DatabaseCard.copy.confirmWithoutCopy', { name })
      )
      return saved && next
    })
  }
  const onDelete = (index: number) => {
    if (isOutdated()) return
    const database = databases[index]
    const { name } = database.dbMeta.get()
    const question = t(
      isUntouched(database)
        ? 'DatabaseCard.confirmDeleteEmpty'
        : 'DatabaseCard.confirmDelete',
      { name }
    )
    if (!window.confirm(question)) return
    run(index, 'delete', () =>
      replaceAfterCopying(
        (options) => deleteData(database, active, options),
        t('DatabaseCard.confirmDeleteWithoutCopy', { name })
      )
    )
  }
  return { saving: !!state, onRestore, onDelete }
}

export function SlotCopyInfo({
  slot,
  name,
  disabled,
  locked,
  onRestore,
}: {
  slot: number
  /** Of the database in the slot. */
  name: string
  disabled: boolean
  /** Live Import manages the slot. */
  locked: boolean
  onRestore: (header: string) => void
}) {
  const { t } = useTranslation('page_settings')
  const contents = useContents()
  const header = useSlotCopyHeader(slot)
  const reasonId = useId()
  if (header === undefined) return null
  const summary = parseSlotCopyHeader(header)
  const onDelete = () => {
    if (!window.confirm(t('DatabaseCard.copy.confirmDelete', { name }))) return
    if (!deleteSlotCopy(slot, header) && !isOutdated())
      alert(t('DatabaseCard.copy.changed'))
  }
  return (
    <fieldset
      aria-label={t('DatabaseCard.copy.title')}
      className="mt-1 flex min-w-0 flex-col gap-1 rounded-lg bg-card px-4 py-3"
    >
      <p>
        <span className="block font-semibold">
          {summary
            ? t('DatabaseCard.copy.date', {
                date: formatDate(summary.date),
              })
            : t('DatabaseCard.copy.title')}
        </span>
        {summary && <span className="block">{contents(summary)}</span>}
        <span className="block text-muted-foreground">
          {t('DatabaseCard.copy.origin')}
        </span>
      </p>
      {locked && <p id={reasonId}>{t('DatabaseCard.copy.locked')}</p>}
      <div className="-mx-2.5 flex flex-wrap">
        <Button
          variant="ghost"
          size="sm"
          className={actionStyle}
          disabled={disabled || locked}
          aria-describedby={locked ? reasonId : undefined}
          onClick={() => onRestore(header)}
        >
          <HistoryIcon aria-hidden />
          {t('DatabaseCard.copy.restore')}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className={actionStyle}
          disabled={disabled}
          onClick={onDelete}
        >
          <Trash2Icon aria-hidden />
          {t('DatabaseCard.copy.delete')}
        </Button>
      </div>
    </fieldset>
  )
}
