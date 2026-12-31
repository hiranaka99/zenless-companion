import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import { shorten } from '@zenless-companion/common/util'
import type {
  LiveImportChoices,
  LiveImportMatch,
  LiveImportPreview,
  LiveSnapshot,
  ZzzDatabase,
} from '@zenless-companion/zzz/db'
import {
  isBuiltInLiveImportOrigin,
  type ReviewError,
  reviewError,
  useDatabaseContext,
  useLiveImport,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Notice } from '@zenless-companion/zzz/kit/notice'
import { Switch } from '@zenless-companion/zzz/kit/switch'
import {
  actionStyle,
  SettingsSection,
} from '@zenless-companion/zzz/ui/settings'
import { cn } from 'cn'
import type { TFunction } from 'i18next'
import { ExternalLinkIcon } from 'lucide-react'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { GearMatches } from './GearMatches'

const FETCHER_REPO_URL = 'https://github.com/hiranaka99/ZZZ-Fetcher'

const managedMessages = {
  disconnected: 'managedDisconnected',
  waitingForLogin: 'managedWaiting',
  waitingForInventory: 'managedWaiting',
  outOfDate: 'managedOutOfDate',
  unverifiable: 'managedUnverifiable',
} as const

// The installed pilot exposes test updates through its tray icon. The
// development build still has a separate Game sync menu and Live Import switch.
const installedMessages = {
  connecting: 'syncConnecting',
  disconnected: 'syncDisconnected',
  waitingForLogin: 'syncWaiting',
  waitingForInventory: 'syncWaiting',
  outOfDate: 'syncOutOfDate',
  unverifiable: 'syncUnverifiable',
  incompatible: 'syncIncompatible',
  invalidMessage: 'syncInvalid',
} as const

const realMessages = {
  ...installedMessages,
  waitingForLogin: 'waitingForLogin',
  waitingForInventory: 'captureWaiting',
  outOfDate: 'captureLoss',
  unverifiable: 'captureUnverifiable',
} as const

const captureMessages = {
  packet_loss: 'captureLoss',
  incomplete_initial_inventory: 'captureIncomplete',
  decode_error: 'captureInvalid',
  capture_interrupted: 'captureInterrupted',
} as const

export function LiveImportSection() {
  const switchId = useId()
  const { t } = useTranslation('page_settings')
  const { managed, followsGameSync, enabled, setEnabled, status } =
    useLiveImport()
  if (followsGameSync && !enabled && (status === 'off' || !managed)) return null
  return (
    <SettingsSection
      title={
        followsGameSync ? (
          t('liveImport.title')
        ) : (
          <span className="flex items-center justify-between gap-4 max-md:min-h-11">
            <label htmlFor={switchId} className="flex-1 cursor-pointer">
              {t('liveImport.title')}
            </label>
            <Switch
              id={switchId}
              checked={enabled}
              disabled={status === 'unsupported' || status === 'outdatedTab'}
              onCheckedChange={setEnabled}
            />
          </span>
        )
      }
      about={
        !managed && (
          <a
            href={FETCHER_REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="whitespace-nowrap text-primary underline underline-offset-4 hover:text-heading"
          >
            {t('liveImport.getFetcher')}
            <ExternalLinkIcon
              className="ml-1 inline size-3.5 align-[-0.1em]"
              aria-hidden
            />
          </a>
        )
      }
    >
      <LiveImportContent />
    </SettingsSection>
  )
}

export function LiveImportContent() {
  const { t } = useTranslation('page_settings')
  const {
    managed,
    followsGameSync,
    status,
    activeOrigin,
    captureIssue,
    snapshot,
    linkedSlot,
    liveAccountId,
    problem,
    unknownItems,
  } = useLiveImport()
  const accountId = snapshot?.account.id ?? liveAccountId
  const { database } = useDatabaseContext()
  const { name } = useDataEntryBase(database.dbMeta)
  const reason = problem ?? status
  const syncMessages = managed === 'real' ? realMessages : installedMessages
  function message() {
    if (captureIssue)
      // Fetcher reports items it doesn't know under two of these reasons.
      return captureIssue.message.startsWith(
        "This version of ZZZ-Fetcher doesn't know "
      )
        ? t('liveImport.captureUpdate')
        : t(`liveImport.${captureMessages[captureIssue.reason]}`)
    if (managed && followsGameSync && reason in syncMessages)
      return t(
        `liveImport.${syncMessages[reason as keyof typeof syncMessages]}`
      )
    if (managed && status in managedMessages)
      return t(
        `liveImport.${managedMessages[status as keyof typeof managedMessages]}`
      )
    if (linkedSlot) return t('liveImport.switchSlot', { slot: linkedSlot })
    if (status === 'standby' && activeOrigin)
      return t('liveImport.otherTab', { origin: activeOrigin })
    if (status === 'disconnected' && !isBuiltInLiveImportOrigin(window.origin))
      return t('liveImport.disconnectedSite', { origin: window.origin })
    if (unknownItems) return unknownMessage(t, unknownItems)
    if (followsGameSync && reason === 'live')
      return t('liveImport.syncLive', { slot: database.dbIndex, name })
    return t(`liveImport.${reason}`)
  }
  return (
    <>
      <p
        role="status"
        className={cn(
          status === 'off' && 'sr-only',
          followsGameSync && 'flex items-baseline gap-2 wrap-anywhere'
        )}
      >
        {followsGameSync && (
          <span
            aria-hidden
            className={cn(
              'size-2 shrink-0 rounded-full',
              status === 'live' && !linkedSlot
                ? 'bg-positive'
                : 'bg-muted-foreground'
            )}
          />
        )}
        {message()}
      </p>
      {captureIssue && (
        <details className="wrap-anywhere text-sm">
          <summary className="cursor-pointer">
            {t('liveImport.captureDetails')}
          </summary>
          <p>{captureIssue.message.slice(0, 500)}</p>
        </details>
      )}
      {/* While live, the row of the slot below names the account. */}
      {accountId && status !== 'live' && (
        <p className="wrap-anywhere font-semibold">
          {t('liveImport.verified', { account: accountId })}{' '}
          {status !== 'paused' && (
            <>→ {t('liveImport.slot', { slot: database.dbIndex, name })}</>
          )}
        </p>
      )}
      {accountId && status === 'reviewRequired' && snapshot && (
        <Review
          key={`${database.dbIndex}:${snapshot.account.id}`}
          snapshot={snapshot}
          database={database}
        />
      )}
    </>
  )
}

// The app has no names for these, so split their keys into words.
function words(key: string) {
  return key
    .replace(/(\p{Ll}|\d)(?=\p{Lu})|(\p{L})(?=\d)/gu, '$& ')
    .replace(/(\p{Lu})(?=\p{Lu}\p{Ll})/gu, '$& ')
}
// Another program sends these keys, so limit what they can fill.
const maxNames = 5
const maxNameLength = 40
function unknownMessage(t: TFunction<'page_settings'>, keys: string[]) {
  const names = keys
    .slice(0, maxNames)
    .map((key) => shorten(words(key), maxNameLength))
    .join(', ')
  const more = keys.length - maxNames
  // The app also looks for placeholders and other texts in inserted values.
  const interpolation = { skipOnVariables: true }
  return more > 0
    ? t('liveImport.manyUnknownItems', { names, more, interpolation })
    : t('liveImport.unknownItems', { names, interpolation })
}

function Review({
  snapshot,
  database,
}: {
  snapshot: LiveSnapshot
  database: ZzzDatabase
}) {
  const { t } = useTranslation('page_settings')
  const { confirm } = useLiveImport()
  const [pending, setPending] = useState<{
    snapshot: LiveSnapshot
    database: ZzzDatabase
    review: LiveImportPreview
    choices: LiveImportChoices
  }>()
  const [error, setError] = useState<{
    kind: ReviewError
    snapshot: LiveSnapshot
  }>()
  const [mirror, setMirror] = useState(true)
  const mirrorId = useId()
  const mirrorHintId = useId()
  const current =
    pending?.snapshot === snapshot && pending.database === database
  const attempt = useRef<LiveImportPreview | undefined>(undefined)
  const [backingUp, setBackingUp] = useState<{
    snapshot: LiveSnapshot
    database: ZzzDatabase
  }>()
  const busy =
    backingUp?.snapshot === snapshot && backingUp.database === database
  useLayoutEffect(
    () => () => {
      attempt.current = undefined
      database.liveImport.cancel()
    },
    [database, snapshot]
  )
  function start(choices: LiveImportChoices | 'auto' | 'mirror' = {}) {
    setBackingUp(undefined)
    setError(undefined)
    const plan = database.liveImport.preview(snapshot, choices)
    if (typeof plan === 'string') {
      cancel()
      return setError({ kind: reviewError(plan), snapshot })
    }
    if (typeof choices === 'string') return link(plan)
    setPending({ snapshot, database, review: plan, choices })
  }
  function cancel() {
    database.liveImport.cancel()
    setPending(undefined)
  }
  async function link(review: LiveImportPreview) {
    attempt.current = review
    if (review.mirror) setBackingUp({ snapshot, database })
    const result = await confirm(review)
    if (attempt.current !== review) return
    if (review.mirror) setBackingUp(undefined)
    if (result !== 'applied') {
      cancel()
      setError({ kind: result, snapshot })
    }
  }
  function errorMessage() {
    if (!error)
      return (pending || (backingUp && !busy)) && t('liveImport.changed')
    if (error.kind !== 'unknownItems' && error.kind !== 'invalidMessage')
      return t(`liveImport.${error.kind}`)
    // A later inventory can be broken, or have other unknown items or none.
    const unknown = database.liveImport.unknownItems(snapshot)
    if (!unknown) return t('liveImport.invalidMessage')
    if (unknown.length > 0) return unknownMessage(t, unknown)
    return (
      error.kind === 'invalidMessage' &&
      error.snapshot === snapshot &&
      t('liveImport.invalidMessage')
    )
  }
  if (!current) {
    const message = errorMessage()
    return (
      <>
        {message && <Notice tone="warning">{message}</Notice>}
        <p>
          {t('liveImport.automatic', {
            localDiscs: database.discs.size,
            localEngines: database.wengines.size,
            discs: snapshot.discs.length,
            engines: snapshot.wengines.length,
          })}
        </p>
        <div className="flex gap-3">
          <Switch
            id={mirrorId}
            className="mt-0.5"
            disabled={busy}
            checked={mirror}
            aria-describedby={mirrorHintId}
            onCheckedChange={setMirror}
          />
          <div>
            <label
              htmlFor={mirrorId}
              className="block cursor-pointer font-semibold"
            >
              {t('liveImport.mirror')}
            </label>
            <p id={mirrorHintId} className="text-muted-foreground">
              {t(mirror ? 'liveImport.mirrorHint' : 'liveImport.preserve')}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            className={actionStyle}
            disabled={busy}
            aria-busy={busy}
            onClick={() => start(mirror ? 'mirror' : 'auto')}
          >
            {t(mirror ? 'liveImport.linkMirror' : 'liveImport.linkAuto')}
          </Button>
          <Button
            variant="outline"
            className={actionStyle}
            disabled={busy}
            onClick={() => start()}
          >
            {t('liveImport.review')}
          </Button>
        </div>
      </>
    )
  }
  const { review } = pending
  return (
    <div className="flex flex-col gap-4">
      <div>
        <AgentSummary agents={review.agents} />
        <GearSummary label={t('liveImport.discs')} matches={review.discs} />
        <GearSummary
          label={t('liveImport.wengines')}
          matches={review.wengines}
        />
      </div>
      <p className="text-muted-foreground">{t('liveImport.preserve')}</p>
      {review.conflicts.length > 0 && (
        <GearMatches
          snapshot={snapshot}
          review={review}
          choices={pending.choices}
          onChange={start}
        />
      )}
      {review.ready ? (
        <EquipmentChanges changes={review.equipment} />
      ) : (
        <p>{t('liveImport.pendingEquipment')}</p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          className={actionStyle}
          disabled={!review.ready}
          onClick={() => link(review)}
        >
          {t('liveImport.approve')}
        </Button>
        <Button variant="outline" className={actionStyle} onClick={cancel}>
          {t('liveImport.cancel')}
        </Button>
      </div>
    </div>
  )
}

function AgentSummary({ agents }: { agents: LiveImportPreview['agents'] }) {
  const { t } = useTranslation('page_settings')
  const counts = { add: 0, update: 0, unchanged: 0 }
  for (const { action } of agents) counts[action]++
  const values = {
    added: counts.add,
    updated: counts.update,
    unchanged: counts.unchanged,
  }
  return (
    <p>
      <Trans t={t} i18nKey="liveImport.agents" values={values} />
    </p>
  )
}

function GearSummary({
  label,
  matches,
}: {
  label: string
  matches: LiveImportMatch[]
}) {
  const { t } = useTranslation('page_settings')
  const counts = { separate: 0, match: 0, unresolved: 0 }
  for (const { decision } of matches) counts[decision.kind]++
  const values = {
    label,
    added: counts.separate,
    matched: counts.match,
    pending: counts.unresolved,
  }
  return (
    <p>
      <Trans t={t} i18nKey="liveImport.gear" values={values} />
    </p>
  )
}

function EquipmentChanges({
  changes,
}: {
  changes: LiveImportPreview['equipment']
}) {
  const { t } = useTranslation([
    'page_settings',
    'charNames_gen',
    'discNames_gen',
    'wengineNames_gen',
  ])
  if (!changes.length) return null
  return (
    <div>
      <h3 className="mb-1 font-semibold">{t('liveImport.equipment')}</h3>
      <ul
        aria-label={t('liveImport.equipment')}
        className="flex max-h-64 list-disc flex-col gap-1 overflow-y-auto pl-5"
      >
        {changes.map(({ agent, slot, before, after }) => {
          function label(item: typeof before) {
            if (!item) return t('liveImport.empty')
            const name =
              slot === 'wengine'
                ? t(`wengineNames_gen:${item.key}`)
                : t(`discNames_gen:${item.key}`)
            return `${name} (${item.id})`
          }
          return (
            <li key={`${agent}:${slot}`}>
              {t('liveImport.move', {
                agent: t(`charNames_gen:${agent}`),
                position:
                  slot === 'wengine'
                    ? t('liveImport.wengine')
                    : t('liveImport.discSlot', { slot }),
                before: label(before),
                after: label(after),
              })}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
