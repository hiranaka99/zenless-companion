import {
  useDataEntryBase,
  useDataManagerValues,
} from '@zenless-companion/common/database-ui'
import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import { discMaxLevel, isCharacterKey } from '@zenless-companion/zzz/consts'
import {
  type DiscReview,
  type ICachedDisc,
  isSavedBuild,
  reviewDecisions,
} from '@zenless-companion/zzz/db'
import {
  useDatabaseContext,
  useDisc,
  useLiveImportStatus,
} from '@zenless-companion/zzz/db-ui'
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@zenless-companion/zzz/kit/select'
import { CombinationProvider } from '@zenless-companion/zzz/page-optimize/combinations'
import {
  discActions,
  pendingDiscActions,
} from '@zenless-companion/zzz/solver/disc-advice'
import { discMainValue, discSubstats } from '@zenless-companion/zzz/ui/disc'
import {
  DiscAdviceProvider,
  useDiscAdvice,
  useDiscWatches,
} from '@zenless-companion/zzz/ui/disc-advice'
import { gearCopyNumber } from '@zenless-companion/zzz/util'
import { CheckIcon } from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import { Advice } from './Advice'
import { PinProvider } from './DiscPin'
import { LockPreferences } from './LockPreferences'

const filters = [
  'all',
  'pending',
  ...discActions,
  'selected',
  'new',
  'upgraded',
  'ambiguous',
  ...reviewDecisions,
] as const

function ConnectionStatus() {
  const status = useLiveImportStatus()
  const { t } = useTranslation('disc')
  function message() {
    switch (status) {
      case 'live':
      case 'off':
      case 'connecting':
      case 'disconnected':
      case 'reviewRequired':
      case 'waitingForLogin':
      case 'outOfDate':
        return t(`review.connection.${status}`)
      case 'waitingForInventory':
      case 'resyncing':
        return t('review.connection.waiting')
      default:
        return t('review.connection.paused')
    }
  }
  return (
    <p role="status" className="text-sm text-muted-foreground">
      {message()}
    </p>
  )
}

export function Review({
  preview,
  children,
}: {
  preview: string | null
  children: ReactNode
}) {
  return (
    <DiscAdviceProvider
      preview={children && isCharacterKey(preview) ? preview : undefined}
    >
      <div className="@container max-w-7xl space-y-5">
        {children ? (
          <>
            <ConnectionStatus />
            {children}
          </>
        ) : (
          <CombinationProvider>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
              <ConnectionStatus />
              <LockPreferences />
            </div>
            <PinProvider>
              <DiscReviewList />
            </PinProvider>
          </CombinationProvider>
        )}
      </div>
    </DiscAdviceProvider>
  )
}

function DiscReviewList() {
  const { t, i18n } = useTranslation(['disc', 'charNames_gen'])
  const { database } = useDatabaseContext()
  const { rows } = useDataEntryBase(database.discReviews)
  const { agents } = useDiscWatches()
  const advise = useDiscAdvice()
  const [params, setParams] = useSearchParams()
  const copy = params.get('copy')
  const selected =
    copy === null
      ? undefined
      : rows.find((row) => database.discReviews.copyKey(row) === copy)
  const filter = filters.find((key) => key === params.get('filter')) ?? 'all'
  const [focused, setFocused] = useState<string>()
  const action = discActions.find((key) => key === filter)
  function setFilter(value: string) {
    const next = new URLSearchParams(params)
    next.delete('copy')
    if (value === 'all') next.delete('filter')
    else next.set('filter', value)
    setParams(next, { replace: true, preventScrollReset: true })
  }
  const builds = useDataManagerValues(database.generatedBuildList)
  const references = useMemo(() => {
    const byPiece = new Map<string, string[]>()
    for (const build of builds) {
      if (!isSavedBuild(build)) continue
      const name = build.automatic
        ? t('review.before', {
            date: new Date(build.savedDate).toLocaleString(i18n.language),
          })
        : build.name || t('review.unnamed')
      const label = `${t(`charNames_gen:${build.agent}`)} · ${name}`
      for (const id of [
        ...Object.values(build.builds[0].discIds),
        build.builds[0].wengineId,
      ]) {
        if (!id) continue
        const names = byPiece.get(id) ?? []
        names.push(label)
        byPiece.set(id, names)
      }
    }
    return byPiece
  }, [builds, i18n.language, t])
  const stale = copy !== null && !selected && (
    <p role="status" className="py-2">
      {t('queue.stale')}
    </p>
  )
  if (!rows.length)
    return (
      <>
        {stale}
        <p className="py-6 text-muted-foreground">{t('review.empty')}</p>
      </>
    )
  const visible = selected
    ? [selected]
    : rows.filter((row) => {
        if (filter === 'all' || filter === row.decision) return true
        // A late result can change this action while the player is still
        // using the row. Keep its controls mounted until focus leaves.
        if (action && focused === database.discReviews.copyKey(row)) return true
        if (row.decision) return false
        if (!action) return filter === 'pending' || filter === row.source
        const disc = database.discs.get(row.id)
        return disc && pendingDiscActions(disc, advise(disc)).includes(action)
      })
  return (
    <div>
      {stale}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
        <div className="flex flex-wrap items-baseline gap-x-3 text-muted-foreground text-sm">
          <h2 className="font-display text-3xl text-heading">
            {t('review.title')} · {visible.length}
          </h2>
          {!agents.length && (
            <Link
              to="/discs?view=farming"
              className="inline-flex items-center text-primary underline max-md:min-h-11 pointer-coarse:min-h-11"
            >
              {t('advice.choose')}
            </Link>
          )}
          <p>{t('review.localOnly')}</p>
        </div>
        {selected ? (
          <Link
            className="inline-flex items-center text-primary underline max-md:min-h-11 pointer-coarse:min-h-11"
            to="/discs?view=review"
          >
            {t('queue.back')}
          </Link>
        ) : (
          <Select value={filter} onValueChange={setFilter}>
            <SelectTrigger
              aria-label={t('review.filter')}
              className="max-md:min-h-11 pointer-coarse:min-h-11"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {filters.map((key) => (
                <SelectItem
                  key={key}
                  value={key}
                  className="max-md:min-h-11 pointer-coarse:min-h-11"
                >
                  {t(`review.${key}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      {visible.length ? (
        visible.map((row) => (
          <ReviewRow
            key={database.discReviews.copyKey(row)}
            row={row}
            references={references}
            setFocused={setFocused}
          />
        ))
      ) : (
        <p role="status">{t('inventory.noMatches')}</p>
      )}
    </div>
  )
}

function ReviewRow({
  row,
  references,
  setFocused,
}: {
  setFocused: (key?: string) => void
  row: DiscReview
  references: ReadonlyMap<string, string[]>
}) {
  const saved = references.get(row.id)
  const { database } = useDatabaseContext()
  const { t, i18n } = useTranslation([
    'disc',
    'discNames_gen',
    'charNames_gen',
    'statKey_gen',
  ])
  const { id, decision, source } = row
  const disc = useDisc(id)
  if (!disc) return null
  const { setKey, slotKey, rarity, level, location, mainStatKey } = disc
  const set = t(`discNames_gen:${setKey}`)
  const slot = t('slotName', { slotKey })
  const copy = t('duplicateCopy', { number: gearCopyNumber(id) })
  return (
    <article
      onFocus={() => setFocused(database.discReviews.copyKey(row))}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused()
      }}
      aria-label={`${set} · ${slot} · ${copy}`}
      className="grid grid-cols-1 gap-x-6 gap-y-2 border-t py-4 text-sm tabular-nums [overflow-wrap:anywhere] @2xl:grid-cols-[1.2fr_1fr] @5xl:grid-cols-[1.15fr_1fr_22rem]"
    >
      <div className="flex items-start gap-3">
        <img src={discDefIcon(setKey)} alt="" className="size-12 shrink-0" />
        <div className="min-w-0 space-y-1">
          <h3 className="font-semibold text-heading text-base leading-tight">
            {set} · {slot}
          </h3>
          <p className="text-muted-foreground">
            {t('review.stats', { rank: rarity, level })} · {copy}
            {location && (
              <>
                {' '}
                ·{' '}
                {t('editor.equippedBy', {
                  owner: t(`charNames_gen:${location}`),
                })}
              </>
            )}
          </p>
          <div className="flex flex-wrap gap-x-3">
            <strong>
              {t(`statKey_gen:${mainStatKey}`)} {discMainValue(disc)}
            </strong>
            {discSubstats(disc).map(({ key, value, upgrades }) => (
              <span key={key}>
                {t(`statKey_gen:${key}`)} {value}
                {upgrades > 0 && ` (+${upgrades})`}
              </span>
            ))}
          </div>
          {source === 'ambiguous' && !decision && (
            <p>{t('review.ambiguousWarning')}</p>
          )}
          <GameMarks disc={disc} />
          {saved && (
            <p>
              {t('review.saved')} ·{' '}
              {getListFormat(i18n.language, { type: 'unit' }).format(saved)}
            </p>
          )}
        </div>
      </div>
      <Advice disc={disc} row={row} references={references} />
      <div className="space-y-2 @2xl:col-span-full @5xl:col-span-1 @5xl:col-start-3">
        {!decision && source !== 'ambiguous' && (
          <p className="text-muted-foreground">{t(`review.${source}`)}</p>
        )}
        <div className="grid grid-cols-2 gap-1.5 @sm:flex @sm:flex-wrap">
          {reviewDecisions
            .filter(
              (value) => value !== 'level' || level < discMaxLevel[rarity]
            )
            .map((value) => (
              <Button
                key={value}
                variant={value === decision ? 'default' : 'outline'}
                size="sm"
                className="px-2 max-md:h-11 pointer-coarse:h-11"
                aria-pressed={decision === value}
                onClick={() => database.discReviews.decide(id, value)}
              >
                {value === decision && <CheckIcon />}
                {t(`review.${value}`)}
              </Button>
            ))}
          {decision && (
            <Button
              variant="ghost"
              size="sm"
              className="max-md:h-11 pointer-coarse:h-11"
              onClick={() => database.discReviews.undo(id)}
            >
              {t('review.undo')}
            </Button>
          )}
        </div>
      </div>
    </article>
  )
}

function GameMarks({ disc }: { disc: ICachedDisc }) {
  const { database } = useDatabaseContext()
  const { t } = useTranslation('disc')
  if (!database.liveImport.gameId(disc.id)) {
    // False may simply be a file default. Only show positive local marks.
    if (!disc.lock && !disc.trash) return null
    return (
      <p className="flex flex-wrap gap-x-2">
        {disc.lock && <span>{t('review.inventoryLock')}</span>}
        {disc.trash && (
          <strong className="text-destructive">
            {t('review.inventoryDiscard')}
          </strong>
        )}
      </p>
    )
  }
  const flags = database.discReviews.liveFlags(disc.id)
  return (
    <p className="flex flex-wrap gap-x-2">
      <span className="text-muted-foreground">{t('review.reported')} ·</span>
      <span>
        {flags?.lock === undefined
          ? t('review.lockUnknown')
          : flags.lock
            ? t('review.locked')
            : t('review.unlocked')}
      </span>
      {flags?.trash !== false && (
        <>
          <span aria-hidden="true">·</span>
          {flags?.trash ? (
            <strong className="text-destructive">
              {t('review.discarded')}
            </strong>
          ) : (
            <span>{t('review.discardUnknown')}</span>
          )}
        </>
      )}
    </p>
  )
}
