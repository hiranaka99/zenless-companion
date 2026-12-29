import {
  useDataEntryBase,
  useDataManagerSize,
} from '@zenless-companion/common/database-ui'
import { range, shouldShowDevComponents } from '@zenless-companion/common/util'
import {
  getSlotSummary,
  isOutdated,
  type SlotSummary,
} from '@zenless-companion/zzz/db'
import {
  downloadDatabase,
  downloadJSON,
  useDatabaseContext,
  useInventoryLocked,
  useOutdated,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { LazyInput } from '@zenless-companion/zzz/kit/lazy-input'
import {
  ArrowLeftRightIcon,
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  Trash2Icon,
  UploadIcon,
} from 'lucide-react'
import {
  type ComponentProps,
  lazy,
  type ReactNode,
  type RefObject,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { actionStyle, SettingsSection } from './SettingsSection'
import { type PendingEdits, SlotCopyInfo, useSlotChanges } from './SlotCopy'
import { formatDate, useContents } from './useContents'

const UploadDialog = lazy(() =>
  import('./UploadCard.js').then(({ UploadDialog }) => ({
    default: UploadDialog,
  }))
)

/** Upload and download for the database in use, then the four databases. */
export function DatabaseSettings() {
  const { t } = useTranslation('page_settings')
  const { database, databases } = useDatabaseContext()
  const active = useActiveSummary()
  // Kept above the rows, which remount when another tab swaps the slots.
  const [uploadIndex, setUploadIndex] = useState<number>()
  const closeUpload = () => setUploadIndex(undefined)
  const edits = useRef<PendingEdits>(new Map())
  const { saving, onRestore, onDelete } = useSlotChanges(edits)
  const activeIndex = database.dbIndex - 1
  // Replacements and cross-tab reloads publish a new array of lazy slots.
  const summaries = useMemo(
    () =>
      range(0, 3).map((i) =>
        i === activeIndex ? undefined : getSlotSummary(databases, i)
      ),
    [databases, activeIndex]
  )

  return (
    <>
      {uploadIndex !== undefined && (
        <Suspense fallback={null}>
          <UploadDialog index={uploadIndex} onClose={closeUpload} />
        </Suspense>
      )}
      <SettingsSection title={t('files.title')}>
        <p className="wrap-anywhere">
          <Trans
            t={t}
            i18nKey="files.current"
            values={{ name: active.name }}
            tOptions={{ interpolation: { skipOnVariables: true } }}
          />
        </p>
        <FileActions
          index={activeIndex}
          summary={active}
          saving={saving}
          onUpload={() => setUploadIndex(activeIndex)}
        />
      </SettingsSection>
      <SettingsSection title={t('DatabaseCard.title')}>
        <div>
          {range(0, 3).map((i) => (
            <DatabaseRow
              // The row of another slot has its own edits and buttons.
              key={`${i}:${i === activeIndex}`}
              index={i}
              summary={summaries[i] ?? active}
              edits={edits}
              saving={saving}
              onRestore={(header) => onRestore(i, header)}
              onDelete={() => onDelete(i)}
              onUpload={() => setUploadIndex(i)}
            />
          ))}
        </div>
      </SettingsSection>
    </>
  )
}

function useActiveSummary(): SlotSummary {
  const { database } = useDatabaseContext()
  const { name, lastEdit } = useDataEntryBase(database.dbMeta)
  const accountId = useDataEntryBase(
    database.dbMeta,
    () => database.liveImport.accountId
  )
  const numChar = useDataManagerSize(database.chars)
  const numDiscs = useDataManagerSize(database.discs)
  const numWengines = useDataManagerSize(database.wengines)
  const { items, bangboo } = useDataEntryBase(database.accountData)
  const { pulls } = useDataEntryBase(database.pullHistory)
  const numSquads = useDataManagerSize(database.namedSquads)
  const { plans } = useDataEntryBase(database.plans)
  const { manual } = useDataEntryBase(database.discFarming)
  const numGoals = useDataEntryBase(
    database.optimizationGoals,
    () => database.optimizationGoals.size
  )
  return {
    name,
    lastEdit,
    numChar,
    numDiscs,
    numWengines,
    numItems: items?.length,
    numBangboo: bangboo?.length,
    numPulls: pulls.length,
    numSquads,
    numPlans: plans.length,
    numWatchedAgents: manual.length,
    numGoals,
    accountId,
  }
}

const hasData = ({
  name: _,
  lastEdit: __,
  accountId: ___,
  ...counts
}: SlotSummary) => Object.values(counts).some(Boolean)

type SlotProps = {
  index: number
  summary: SlotSummary
  /** A restore or delete is being saved, to this or another slot. */
  saving: boolean
  onUpload: () => void
}

function RowButton(props: ComponentProps<typeof Button>) {
  return <Button variant="ghost" size="sm" {...props} className={actionStyle} />
}

/** What a player can do with the file of a database. */
function FileActions({
  index,
  summary,
  saving,
  onUpload,
  children,
}: SlotProps & { children?: ReactNode }) {
  const { t } = useTranslation('page_settings')
  const { databases, database: mainDB } = useDatabaseContext()
  const outdated = useOutdated()
  const locked = useInventoryLocked(summary)
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2000)
    return () => window.clearTimeout(timer)
  }, [copied])
  const current = mainDB.dbIndex === index + 1
  // A newer version may have saved the other slots in its own format.
  const canOpen = () => current || !isOutdated()
  const filled = hasData(summary)
  const canCopy = current || !outdated
  const copyToClipboard = () => {
    if (!canOpen()) return
    navigator.clipboard
      .writeText(JSON.stringify(databases[index].exportZOOD()))
      .then(() => setCopied(true))
      .catch(console.error)
  }
  const download = () => {
    if (canOpen()) downloadDatabase(databases[index])
  }
  const downloadBackup = () => {
    const JSONStr = mainDB.liveImport.backupJSON()
    if (JSONStr) downloadJSON(`${summary.name.trim()}_before-sync`, JSONStr)
  }
  const Action = current ? FileButton : RowButton

  return (
    <>
      {locked && (
        <p className="text-muted-foreground">
          {t('ui:liveImport.lockedInventory')}
        </p>
      )}
      <div
        className={current ? 'flex flex-wrap gap-2' : '-mx-2.5 flex flex-wrap'}
      >
        <Action
          disabled={locked || saving || outdated}
          onClick={() => {
            if (!isOutdated()) onUpload()
          }}
        >
          <UploadIcon aria-hidden />
          {t('DatabaseCard.button.upload')}
        </Action>
        {filled && (
          <>
            <Action disabled={!canCopy} onClick={download}>
              <DownloadIcon aria-hidden />
              {t('DatabaseCard.button.download')}
            </Action>
            <Action disabled={!canCopy} onClick={copyToClipboard}>
              {copied ? <CheckIcon aria-hidden /> : <CopyIcon aria-hidden />}
              <span aria-live="polite">
                {t(`DatabaseCard.button.${copied ? 'copied' : 'copy'}`)}
              </span>
            </Action>
          </>
        )}
        {current && mainDB.liveImport.hasBackup && (
          <Action disabled={outdated} onClick={downloadBackup}>
            <DownloadIcon aria-hidden />
            {t('liveImport.downloadBackup')}
          </Action>
        )}
        {children}
      </div>
    </>
  )
}

function FileButton(props: ComponentProps<typeof Button>) {
  return <Button variant="outline" {...props} className={actionStyle} />
}

function DatabaseRow({
  index,
  summary,
  edits: { current: edits },
  saving,
  onRestore,
  onDelete,
  onUpload,
}: SlotProps & {
  edits: RefObject<PendingEdits>
  /** `header` is that of the copy that the row shows. */
  onRestore: (header: string) => void
  onDelete: () => void
}) {
  const {
    databases,
    database: mainDB,
    setDatabase,
    reloadDatabases,
  } = useDatabaseContext()
  const [reset, setReset] = useState(0)
  const { name, lastEdit, accountId } = summary
  const current = mainDB.dbIndex === index + 1
  const locked = useInventoryLocked(summary)
  const { t } = useTranslation('page_settings')
  const contents = useContents()
  const filled = hasData(summary)
  const slot = index + 1
  const outdated = useOutdated()
  // An edit during a restore or delete would be lost, or make it fail.
  const blocked = saving || outdated

  const failed = () => {
    reloadDatabases()
    setReset((value) => value + 1)
    if (!isOutdated()) alert(t('liveImport.failed'))
    return false
  }
  const save = async () => {
    const database = databases[index]
    const onSaved = () => setDatabase(index, database)
    // Active edits are already durable in the live store.
    if (current) {
      onSaved()
      return true
    }
    // Consecutive edits share a sandbox. Only the latest can commit or
    // report failure.
    const edit: Promise<boolean> = database
      .toExtraLocalDB({ onSaved })
      .catch(() => false)
      .then((saved) => {
        if (edits.get(index) !== edit) return false
        edits.delete(index)
        return saved || failed()
      })
    edits.set(index, edit)
    return edit
  }
  function unlink() {
    if (!mainDB.isCurrent()) return void failed()
    const database = databases[index]
    if (database.liveImport.accountId !== accountId) return void failed()
    database.liveImport.unlink()
    save()
  }

  const onSwap = () => {
    if (current || !mainDB.isCurrent()) return
    const database = databases[index]
    if (!database.swapStorage(mainDB)) return
    setDatabase(index, database)
  }

  const onAddDevData = async () => {
    if (!shouldShowDevComponents) return
    if (
      !window.confirm(t('DatabaseCard.confirmDevData', { count: 1000, name }))
    )
      return
    if (!current && isOutdated()) return
    const database = databases[index]
    const { addDevData } = await import('@zenless-companion/zzz/db/devData')
    if (!mainDB.canEditInventory(database)) return
    const { discsAdded, wenginesAdded } = addDevData(database)
    if (!current && !(await save())) return
    alert(t('DatabaseCard.addedDevData', { discsAdded, wenginesAdded }))
  }

  const deleteAndDevActions = (
    <>
      {filled && (
        <RowButton disabled={blocked} onClick={onDelete}>
          <Trash2Icon aria-hidden />
          {t('DatabaseCard.button.delete')}
        </RowButton>
      )}
      {shouldShowDevComponents && (
        <RowButton disabled={locked || blocked} onClick={onAddDevData}>
          Add Dev Data
        </RowButton>
      )}
    </>
  )

  return (
    <fieldset
      aria-label={t('DatabaseCard.slot', { slot })}
      className="flex min-w-0 flex-col gap-2 border-t py-5 first:border-t-0 first:pt-0 last:pb-0"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span aria-hidden className="w-12 text-muted-foreground">
          {t('DatabaseCard.slot', { slot })}
        </span>
        <LazyInput
          key={reset}
          disabled={blocked}
          aria-label={t('DatabaseCard.name', { slot })}
          value={name}
          className="min-w-40 max-w-80 flex-1 font-semibold max-md:h-11"
          onChange={(nextName) => {
            if (!mainDB.isCurrent()) return void failed()
            if (databases[index].dbMeta.get().name === nextName) return
            databases[index].dbMeta.set({ name: nextName })
            save()
          }}
        />
        {current ? (
          <span className="flex items-center gap-1.5 font-semibold text-heading">
            <CheckIcon className="size-4" aria-hidden />
            {t('DatabaseCard.currentDB')}
          </span>
        ) : (
          <Button
            variant="outline"
            disabled={blocked}
            onClick={onSwap}
            className={actionStyle}
          >
            <ArrowLeftRightIcon aria-hidden />
            {t('DatabaseCard.button.swap')}
          </Button>
        )}
      </div>
      <div className="flex flex-col gap-2 sm:pl-16">
        <p>
          {filled ? contents(summary) : t('DatabaseCard.empty')}
          {!!lastEdit && (
            <span className="block text-muted-foreground">
              {t('DatabaseCard.changed', {
                date: formatDate(lastEdit),
              })}
            </span>
          )}
        </p>
        {accountId && (
          <div className="flex flex-wrap items-center gap-x-2">
            <span className="wrap-anywhere">
              {t('liveImport.linked', { account: accountId })}
            </span>
            <RowButton disabled={blocked} onClick={unlink}>
              {t('liveImport.unlink')}
            </RowButton>
          </div>
        )}
        {current ? (
          <div className="-mx-2.5 flex flex-wrap">{deleteAndDevActions}</div>
        ) : (
          <FileActions
            index={index}
            summary={summary}
            saving={saving}
            onUpload={onUpload}
          >
            {deleteAndDevActions}
          </FileActions>
        )}
        <SlotCopyInfo
          slot={slot}
          name={name}
          disabled={blocked}
          locked={locked}
          onRestore={onRestore}
        />
      </div>
    </fieldset>
  )
}
