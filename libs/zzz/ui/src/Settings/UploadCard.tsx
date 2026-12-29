import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import { shorten } from '@zenless-companion/common/util'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  type AccountDataResult,
  type ImportResult,
  type ImportResultCounter,
  type IZenlessObjectDescription,
  isOutdated,
  prepareZOODPreview,
  replaceWith,
  type SquadImportResult,
  type ZzzDatabase,
} from '@zenless-companion/zzz/db'
import {
  useDatabaseContext,
  useInventoryLocked,
} from '@zenless-companion/zzz/db-ui'
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Checkbox } from '@zenless-companion/zzz/kit/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@zenless-companion/zzz/kit/dialog'
import { ReturnFocus } from '@zenless-companion/zzz/kit/return-focus'
import { Textarea } from '@zenless-companion/zzz/kit/textarea'
import type { RejectReason } from '@zenless-companion/zzz/schema'
import { cn } from 'cn'
import { FileTextIcon, FolderOpenIcon, UploadIcon } from 'lucide-react'
import {
  Fragment,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { actionStyle } from './SettingsSection'
import { replaceAfterCopying } from './SlotCopy'

function parseUpload(data: string): IZenlessObjectDescription | string {
  if (!data) return ''
  try {
    const file: IZenlessObjectDescription = JSON.parse(data)
    if (!file || typeof file !== 'object') return 'uploadCard.error.jsonParse'
    if (file.format !== 'ZOOD' && file.format !== 'ZOD')
      return 'uploadCard.error.unknown'
    return file
  } catch {
    return 'uploadCard.error.jsonParse'
  }
}

export function UploadDialog({
  index,
  onClose,
}: {
  index: number
  onClose: () => void
}) {
  const { databases } = useDatabaseContext()
  const database = databases[index]
  const { t } = useTranslation('page_settings')
  const pasteId = useId()
  const fileInput = useRef<HTMLInputElement>(null)
  const [paste, setPaste] = useState('')
  const [parsed, setParsed] = useState<IZenlessObjectDescription | string>('')
  const [filename, setFilename] = useState('')
  const pendingFile = useRef<FileReader | null>(null)
  const [keepNotInImport, setKeepNotInImport] = useState(false)
  const [ignoreDups, setIgnoreDups] = useState(false)
  useEffect(() => () => pendingFile.current?.abort(), [])
  useEffect(() => {
    if (!paste) return
    const timer = window.setTimeout(() => setParsed(parseUpload(paste)), 200)
    return () => window.clearTimeout(timer)
  }, [paste])
  const prepared = useMemo(() => {
    if (typeof parsed === 'string') return parsed
    try {
      return prepareZOODPreview(database, parsed)
    } catch {
      return 'uploadCard.error.unknown'
    }
  }, [parsed, database])
  const { preview, errorMsg } = useMemo(() => {
    if (typeof prepared === 'string') return { errorMsg: prepared }
    try {
      return {
        preview: prepared(keepNotInImport, ignoreDups),
      }
    } catch {
      return { errorMsg: 'uploadCard.error.unknown' }
    }
  }, [prepared, keepNotInImport, ignoreDups])
  const readFile = (file?: File) => {
    if (!file) return
    // A previous preview must not remain confirmable under the new filename.
    pendingFile.current?.abort()
    setParsed('')
    setPaste('')
    setFilename(file.name)
    const reader = new FileReader()
    pendingFile.current = reader
    reader.onload = () => {
      pendingFile.current = null
      setParsed(parseUpload(reader.result as string))
    }
    reader.onerror = () => {
      pendingFile.current = null
      setParsed('uploadCard.error.unknown')
    }
    reader.readAsText(file)
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <ReturnFocus />
      <DialogContent
        aria-modal
        className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 p-0 sm:max-w-3xl"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          readFile(e.dataTransfer.files[0])
        }}
      >
        <div className="flex flex-col gap-1 border-b px-4 py-5 pr-12 md:px-6">
          <DialogTitle className="font-display font-normal text-3xl text-heading">
            {t('uploadCard.title')}
          </DialogTitle>
          <DialogDescription className="wrap-anywhere text-[0.9375rem]">
            <Trans
              t={t}
              i18nKey="uploadCard.into"
              values={{ name: database.dbMeta.get().name, slot: index + 1 }}
              tOptions={{ interpolation: { skipOnVariables: true } }}
            />
          </DialogDescription>
        </div>
        <div className="flex min-h-0 flex-col gap-6 overflow-y-auto px-4 py-5 text-[0.9375rem] md:px-6">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <input
              ref={fileInput}
              hidden
              accept=".json"
              type="file"
              onChange={(e) => {
                readFile(e.target.files?.[0])
                e.target.value = '' // Allow selecting the same file again.
              }}
            />
            <Button
              variant="outline"
              className={actionStyle}
              onClick={() => fileInput.current?.click()}
            >
              <FolderOpenIcon aria-hidden />
              {t('uploadCard.buttons.open')}
            </Button>
            <p
              className={cn(
                'flex min-w-0 items-center gap-2',
                !filename && 'text-muted-foreground max-md:hidden'
              )}
            >
              {filename && <FileTextIcon className="size-4" aria-hidden />}
              <span className="wrap-anywhere">
                {filename || t('uploadCard.hint')}
              </span>
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor={pasteId}>{t('uploadCard.hintPaste')}</label>
            <Textarea
              id={pasteId}
              spellCheck={false}
              // A pasted database is megabytes of text.
              className="field-sizing-fixed h-24 resize-y font-mono md:text-sm"
              value={paste}
              onChange={(e) => {
                pendingFile.current?.abort()
                setFilename('')
                setPaste(e.target.value)
                // Withdraw the previous preview immediately while typing.
                setParsed('')
              }}
            />
          </div>
          <div className="flex flex-col gap-4">
            <UploadOption
              label={t('uploadCard.buttons.detectDups')}
              about={t(
                ignoreDups
                  ? 'uploadCard.tooltip.ignoreDup'
                  : 'uploadCard.tooltip.detectDup'
              )}
              checked={!ignoreDups}
              disabled={!parsed}
              onChange={(checked) => setIgnoreDups(!checked)}
            />
            <UploadOption
              label={t('uploadCard.buttons.delNotInImport')}
              about={t(
                keepNotInImport
                  ? 'uploadCard.tooltip.keepNotInImport'
                  : ignoreDups
                    ? 'uploadCard.tooltip.delNotInImportIgnoreDup'
                    : 'uploadCard.tooltip.delNotInImport'
              )}
              checked={!keepNotInImport}
              disabled={!parsed}
              onChange={(checked) => setKeepNotInImport(!checked)}
            />
          </div>
          {preview ? (
            <ZOODUploadInfo {...preview} database={database} />
          ) : (
            errorMsg && (
              <p role="alert" className="text-destructive">
                {t(errorMsg)}
              </p>
            )
          )}
        </div>
        <ZOUploadAction
          index={index}
          importedDatabase={preview?.importedDatabase}
          parsed={parsed}
          keepNotInImport={keepNotInImport}
          ignoreDups={ignoreDups}
          onClose={onClose}
        />
      </DialogContent>
    </Dialog>
  )
}

function UploadOption({
  label,
  about,
  checked,
  disabled,
  onChange,
}: {
  label: string
  about: string
  checked: boolean
  disabled: boolean
  onChange: (checked: boolean) => void
}) {
  const id = useId()
  const aboutId = useId()
  return (
    <div className={cn('flex gap-3', disabled && 'opacity-60')}>
      <Checkbox
        id={id}
        className="mt-0.5 size-5"
        checked={checked}
        disabled={disabled}
        aria-describedby={aboutId}
        onCheckedChange={(checked) => onChange(checked === true)}
      />
      <div>
        <label htmlFor={id} className="block font-semibold">
          {label}
        </label>
        <p id={aboutId} className="max-w-[75ch] text-muted-foreground text-sm">
          {about}
        </p>
      </div>
    </div>
  )
}

function ZOODUploadInfo({
  importResult: { source, discs, characters, wengines, squads, accountData },
  importedDatabase,
  database,
}: {
  importResult: ImportResult
  importedDatabase: ZzzDatabase
  database: ZzzDatabase
}) {
  const { t } = useTranslation('page_settings')
  return (
    <div>
      <p className="wrap-anywhere pb-4">
        {t('uploadCard.dbSource')} <strong>{source}</strong>
      </p>
      <MergeResult
        result={discs}
        dbTotal={importedDatabase.discs.size}
        type="discs"
      />
      <MergeResult
        result={wengines}
        dbTotal={importedDatabase.wengines.size}
        type="wengines"
      />
      <MergeResult
        result={characters}
        dbTotal={importedDatabase.chars.size}
        type="chars"
      />
      <SquadResult result={squads} dbTotal={importedDatabase.teams.size} />
      {accountData && (
        <AccountDataInfo
          result={accountData}
          numPulls={importedDatabase.pullHistory.get().pulls.length}
        />
      )}
      <PlannedInfo
        title={t('uploadCard.plannedSquads')}
        before={database.namedSquads.size}
        after={importedDatabase.namedSquads.size}
      />
      <PlannedInfo
        title={t('uploadCard.plans')}
        before={database.plans.get().plans.length}
        after={importedDatabase.plans.get().plans.length}
      />
      <PlannedInfo
        title={t('uploadCard.watchedAgents')}
        before={database.discFarming.watches.agents.length}
        after={importedDatabase.discFarming.watches.agents.length}
      />
      <GoalInfo
        before={database.optimizationGoals}
        after={importedDatabase.optimizationGoals}
      />
    </div>
  )
}

function GoalInfo({
  before,
  after,
}: {
  before: ZzzDatabase['optimizationGoals']
  after: ZzzDatabase['optimizationGoals']
}) {
  const { t, i18n } = useTranslation(['page_settings', 'charNames_gen'])
  if (!before.size && !after.size) return null
  const previous = before.get()
  const next = after.get()
  const incoming = new Map(next.goals.map((goal) => [goal.agent, goal]))
  const removed: CharacterKey[] = []
  const replaced: CharacterKey[] = []
  for (const goal of previous.goals) {
    const replacement = incoming.get(goal.agent)
    if (!replacement) removed.push(goal.agent)
    else if (JSON.stringify(goal) !== JSON.stringify(replacement))
      replaced.push(goal.agent)
  }
  const unsupported = (entry: typeof next) =>
    entry.unknown.length + entry.unknownArchived.length
  const names = (keys: CharacterKey[]) =>
    getListFormat(i18n.language).format(
      keys.map((key) => t(`charNames_gen:${key}`))
    )
  return (
    <PreviewSection title={t('goalUpload.title')}>
      <MergedTotal before={before.size} after={after.size} />
      {!!next.goals.length && (
        <p className="basis-full">
          {t('goalUpload.active')}{' '}
          <strong>{names([...incoming.keys()])}</strong>
        </p>
      )}
      {!!replaced.length && (
        <p className={warningStyle}>
          {t('goalUpload.replaced')} <strong>{names(replaced)}</strong>
        </p>
      )}
      {!!removed.length && (
        <p className={warningStyle}>
          {t('goalUpload.removed')} <strong>{names(removed)}</strong>
        </p>
      )}
      {!!(previous.archived.length || next.archived.length) && (
        <p>
          {t('goalUpload.archived')}{' '}
          <strong>
            {previous.archived.length} → {next.archived.length}
          </strong>
        </p>
      )}
      {!!(unsupported(previous) || unsupported(next)) && (
        <p className={warningStyle}>
          {t('goalUpload.unsupported')}{' '}
          <strong>
            {unsupported(previous)} → {unsupported(next)}
          </strong>
        </p>
      )}
    </PreviewSection>
  )
}

/** What the player planned in the app. Files from ZZZ-Fetcher have none. */
function PlannedInfo({
  title,
  before,
  after,
}: {
  title: string
  before: number
  after: number
}) {
  if (!before && !after) return null
  return (
    <PreviewSection title={title}>
      <MergedTotal before={before} after={after} />
    </PreviewSection>
  )
}

const maxNameLength = 60
const fileListStyle =
  'wrap-anywhere max-h-60 basis-full list-disc overflow-y-auto pl-5'

/** Lists why rows were rejected. Rows with the same reasons share a line. */
function Reasons({ reasons }: { reasons: RejectReason[][] }) {
  const { t } = useTranslation('page_settings')
  const lines = useMemo(() => {
    const lines = new Map<string, { row: RejectReason[]; count: number }>()
    for (const row of reasons) {
      const key = JSON.stringify(row)
      const line = lines.get(key)
      if (line) line.count++
      else lines.set(key, { row, count: 1 })
    }
    return [...lines]
  }, [reasons])
  return (
    <ul aria-label={t('uploadCard.rejected.reasons')} className={fileListStyle}>
      {lines.map(([key, { row, count }]) => (
        <li key={key}>
          {row.map((reason, i) => (
            <Fragment key={`${reason.field}:${i}`}>
              {i > 0 && ' · '}
              {t(`uploadCard.rejected.${reason.field}`, {
                slot: 'slotKey' in reason ? reason.slotKey : undefined,
              })}
              {/* Names come from the file, so they never go through t(). */}
              {reason.field !== 'row' && reason.field !== 'substats' && (
                <>
                  {' '}
                  {reason.value === undefined ? (
                    t('uploadCard.rejected.missing')
                  ) : (
                    <bdi>{shorten(reason.value, maxNameLength)}</bdi>
                  )}
                </>
              )}
            </Fragment>
          ))}
          {count > 1 && (
            <>
              {' × '}
              <strong>{count}</strong>
            </>
          )}
        </li>
      ))}
    </ul>
  )
}

/** One kind of record in the file. Its counts share a line where they fit. */
function PreviewSection({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  const titleId = useId()
  return (
    <section
      aria-labelledby={titleId}
      className="grid gap-x-6 gap-y-1 border-t py-4 last:pb-0 md:grid-cols-[11rem_1fr]"
    >
      <h3 id={titleId} className="font-semibold">
        {title}
      </h3>
      <div className="flex min-w-0 flex-wrap gap-x-5 gap-y-1">{children}</div>
    </section>
  )
}

/** The counts that every kind of record has. */
function RowCounts({
  result,
}: {
  result: ImportResultCounter<unknown> | SquadImportResult
}) {
  const total = result.import
  return (
    <>
      <CountRow label="new" count={result.new.length} total={total} />
      <CountRow
        label="unchanged"
        count={result.unchanged.length}
        total={total}
      />
    </>
  )
}

const warningStyle = 'text-rank-s'

function CountRow({
  label,
  count,
  total,
  className,
}: {
  label: string
  count: number
  /** Only for counts of rows in the file. */
  total?: number
  className?: string
}) {
  const { t } = useTranslation('page_settings')
  return (
    <p className={className}>
      {t(`count.${label}`)} <strong>{count}</strong>
      {total !== undefined && ` / ${total}`}
    </p>
  )
}

function MergedTotal({ before, after }: { before: number; after: number }) {
  const { t } = useTranslation('page_settings')
  return (
    <p>
      {t('count.dbTotal')} <strong>{before}</strong> → <strong>{after}</strong>
    </p>
  )
}

function MergeResult({
  result,
  dbTotal,
  type,
}: {
  result: ImportResultCounter<unknown>
  dbTotal: number
  type: 'discs' | 'wengines' | 'chars'
}) {
  const { t } = useTranslation('page_settings')
  const invalidRows = useMemo(
    () =>
      result.invalid.length
        ? JSON.stringify(
            result.invalid,
            (_key, value) =>
              typeof value === 'string' ? shorten(value, maxNameLength) : value,
            2
          )
        : '',
    [result.invalid]
  )
  const total = result.import
  // Agents take their values from the file, even lower ones, and always stay.
  const isAgents = type === 'chars'
  return (
    <PreviewSection title={`${t(`count.${type}`)} ${total}`}>
      <RowCounts result={result} />
      {isAgents ? (
        <CountRow label="updated" count={result.update.length} total={total} />
      ) : (
        <CountRow
          label="upgraded"
          count={result.upgraded.length}
          total={total}
        />
      )}
      {!!result.remove.length && (
        <CountRow
          label="removed"
          count={result.remove.length}
          className={warningStyle}
        />
      )}
      {!!result.remove.length && !!result.invalid.length && (
        <p className={cn('basis-full', warningStyle)}>
          {t(`uploadCard.rejected.removed.${type}`)}
        </p>
      )}
      {!!result.notInImport && (
        <CountRow
          label={isAgents ? 'notInImportKept' : 'notInImport'}
          count={result.notInImport}
        />
      )}
      <MergedTotal before={result.beforeMerge} after={dbTotal} />
      {!!result.invalid.length && (
        <div className="flex basis-full flex-col gap-2">
          <CountRow
            label="invalid"
            count={result.invalid.length}
            total={total}
            className="text-destructive"
          />
          <Reasons reasons={result.invalidReasons} />
          <Textarea
            aria-label={t('count.invalid')}
            className="field-sizing-fixed h-40 resize-y font-mono md:text-sm"
            value={invalidRows}
            disabled
          />
        </div>
      )}
    </PreviewSection>
  )
}

function SquadResult({
  result,
  dbTotal,
}: {
  result: SquadImportResult
  dbTotal: number
}) {
  const { t, i18n } = useTranslation(['page_settings', 'charNames_gen'])
  const omittedId = useId()
  const total = result.import
  function agents(label: string, keys: CharacterKey[], warn = true) {
    if (!keys.length) return null
    return (
      <p className={cn('basis-full', warn && warningStyle)}>
        {label}{' '}
        <strong>
          {getListFormat(i18n.language).format(
            keys.map((key) => t(`charNames_gen:${key}`))
          )}
        </strong>
      </p>
    )
  }
  return (
    <PreviewSection title={`${t('count.squads')} ${total}`}>
      <RowCounts result={result} />
      <CountRow
        label="replaced"
        count={result.replaced.length}
        total={total}
        className={result.replaced.length ? warningStyle : undefined}
      />
      {!!result.kept.length && (
        <CountRow
          label="differentKept"
          count={result.kept.length}
          total={total}
        />
      )}
      {!!result.notInImport && (
        <CountRow label="notInImportKept" count={result.notInImport} />
      )}
      <MergedTotal before={result.beforeMerge} after={dbTotal} />
      {agents(t('uploadCard.replacedSquads'), result.replaced)}
      {agents(t('uploadCard.replacedNotes'), result.replacedNotes)}
      {agents(t('uploadCard.keepGearOn'), result.keepGearOn, false)}
      {agents(t('uploadCard.keepGearOff'), result.keepGearOff)}
      {!!result.omittedTeammates.length && (
        <div className="basis-full">
          <p id={omittedId} className={warningStyle}>
            {t('uploadCard.omittedTeammates')}
          </p>
          <ul aria-labelledby={omittedId} className={fileListStyle}>
            {result.omittedTeammates.map(({ agent, teammates }) => (
              <li key={agent}>
                <strong>{t(`charNames_gen:${agent}`)}</strong>
                {': '}
                {teammates.map((name, i) => (
                  <Fragment key={name}>
                    {i > 0 && ', '}
                    {/* Names come from the file, so they never go through t(). */}
                    <bdi>{shorten(name, maxNameLength)}</bdi>
                  </Fragment>
                ))}
              </li>
            ))}
          </ul>
        </div>
      )}
    </PreviewSection>
  )
}

/** What a file from ZZZ-Fetcher has besides gear and Agents. */
function AccountDataInfo({
  result: { received, newPulls, pullsBefore, otherAccount },
  numPulls,
}: {
  result: AccountDataResult
  numPulls: number
}) {
  const { t } = useTranslation('page_settings')
  const { bangboo, items, channels, pullHistory } = received
  const counts = [
    ['bangboo', bangboo?.length],
    ['items', items?.length],
    ['channels', channels?.length],
  ] as const
  return (
    <PreviewSection title={t('uploadCard.accountData.title')}>
      {counts.map(
        ([key, count]) =>
          count !== undefined && (
            <CountRow key={key} label={key} count={count} />
          )
      )}
      {pullHistory && (
        <>
          <CountRow label="pulls" count={pullHistory.pulls.length} />
          <CountRow
            label="new"
            count={newPulls}
            total={pullHistory.pulls.length}
          />
          <MergedTotal before={pullsBefore} after={numPulls} />
        </>
      )}
      {otherAccount && (
        <p className={cn('basis-full', warningStyle)}>
          {t('uploadCard.accountData.otherAccount')}
        </p>
      )}
    </PreviewSection>
  )
}

type PendingUpload = {
  controller: AbortController
  /** Unset if the save is refused because a saved database changed. */
  endedBy?: 'user' | 'liveImport'
}

function ZOUploadAction({
  index,
  importedDatabase,
  parsed,
  keepNotInImport,
  ignoreDups,
  onClose,
}: {
  index: number
  importedDatabase?: ZzzDatabase
  parsed: IZenlessObjectDescription | string
  keepNotInImport: boolean
  ignoreDups: boolean
  onClose: () => void
}) {
  const {
    databases,
    setDatabase,
    reloadDatabases,
    database: active,
  } = useDatabaseContext()
  const database = databases[index]
  const { t } = useTranslation('page_settings')
  const accountId = useDataEntryBase(
    database.dbMeta,
    () => database.liveImport.accountId
  )
  const locked = useInventoryLocked({ accountId })
  const [status, setStatus] = useState<'idle' | 'saving' | 'refused'>('idle')
  const pending = useRef<PendingUpload | null>(null)
  // A layout effect, so this runs before the button for a new preview can be
  // clicked. A passive one can run after the click and abort that upload.
  useLayoutEffect(
    () => () => pending.current?.controller.abort(),
    [importedDatabase]
  )
  // Only the user changes these or closes the dialog. A new preview without
  // such a change means that the database was reloaded.
  useLayoutEffect(
    () => () => {
      if (pending.current) pending.current.endedBy ??= 'user'
    },
    [parsed, keepNotInImport, ignoreDups]
  )
  useLayoutEffect(() => {
    if (!locked || status === 'refused') return
    if (pending.current) pending.current.endedBy ??= 'liveImport'
    onClose()
  }, [locked, onClose, status])
  // Report once the reloaded database and its preview are on screen.
  useEffect(() => {
    if (status !== 'refused') return
    setStatus('idle')
    if (isOutdated()) return
    // The save can notice Live Import before this page hears of it.
    if (locked || (accountId && active.liveImportEnabled())) {
      onClose()
      alert(t('uploadCard.error.liveImport'))
    } else alert(t('uploadCard.error.databaseChanged'))
  }, [accountId, active, locked, onClose, status, t])
  async function replaceDB() {
    if (!importedDatabase) return
    const controller = new AbortController()
    const { signal } = controller
    const upload: PendingUpload = { controller }
    pending.current = upload
    let refused = false
    setStatus('saving')
    try {
      const saved = await replaceAfterCopying(
        (options) =>
          replaceWith(database, importedDatabase, active, {
            signal,
            ...options,
          }),
        t('DatabaseCard.copy.confirmWithoutCopy', {
          name: database.dbMeta.get().name,
        })
      )
      if (saved) {
        setDatabase(index, importedDatabase)
        onClose()
      } else refused = saved === false
    } catch {
      refused = signal.aborted || isOutdated()
      if (!refused) alert(t('liveImport.failed'))
    }
    if (refused && !upload.endedBy) {
      // The save can notice another tab's change before its storage event.
      if (!signal.aborted && !active.isCurrent()) reloadDatabases()
      setStatus('refused')
      return
    }
    setStatus('idle')
    // The dialog has already closed.
    if (refused && upload.endedBy === 'liveImport')
      alert(t('uploadCard.error.liveImport'))
  }

  return (
    <div className="flex justify-end border-t px-4 py-4 md:px-6">
      <Button
        className={cn(actionStyle, 'max-md:w-full')}
        disabled={!importedDatabase || status !== 'idle'}
        onClick={replaceDB}
      >
        <UploadIcon aria-hidden />
        {t('uploadCard.replaceDatabase')}
      </Button>
    </div>
  )
}
