import {
  useDataEntryBase,
  useDataManagerSize,
  useDataManagerValues,
} from '@zenless-companion/common/database-ui'
import { useMedia } from '@zenless-companion/common/react-util'
import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import { isCharacterKey } from '@zenless-companion/zzz/consts'
import {
  combinationLimits,
  type DiscReview,
  type ICachedDisc,
  isSavedBuild,
} from '@zenless-companion/zzz/db'
import {
  useDatabaseContext,
  useDisc,
  useLiveImportStatus,
} from '@zenless-companion/zzz/db-ui'
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@zenless-companion/zzz/kit/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@zenless-companion/zzz/kit/select'
import {
  CombinationProvider,
  combinationSeconds,
} from '@zenless-companion/zzz/page-optimize/combinations'
import {
  type DiscAdvice,
  discActions,
  pendingDiscActions,
} from '@zenless-companion/zzz/solver/disc-advice'
import { StatLabel } from '@zenless-companion/zzz/svgicons/stat'
import {
  discMainValue,
  discSubstats,
  upgradeOdds,
} from '@zenless-companion/zzz/ui/disc'
import {
  DiscAdviceProvider,
  useDiscAdvice,
  useDiscWatches,
} from '@zenless-companion/zzz/ui/disc-advice'
import { gearCopyNumber } from '@zenless-companion/zzz/util'
import { ChevronDownIcon, SlidersHorizontalIcon } from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import { Advice } from './Advice'
import { PinProvider } from './DiscPin'
import { EquippedBy } from './EquippedBy'
import { InfoButton } from './InfoButton'

const filters = [
  'all',
  ...discActions,
  'selected',
  'new',
  'upgraded',
  'ambiguous',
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
      case 'inventoryDelayed':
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
      {status === 'off' && (
        <Link
          className="ml-2 inline-flex items-center text-primary underline max-md:min-h-11 pointer-coarse:min-h-11"
          to="/settings"
        >
          {t('review.setup')}
        </Link>
      )}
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
            <ConnectionStatus />
            <PinProvider>
              <DiscReviewList />
            </PinProvider>
          </CombinationProvider>
        )}
      </div>
    </DiscAdviceProvider>
  )
}

function CombinationLimit() {
  const { t } = useTranslation('disc')
  const { database } = useDatabaseContext()
  const { combinationLimit } = useDataEntryBase(database.discFarming)
  const phone = useMedia('(max-width: 639.95px)')
  const hint = t('combinations.limitHint', { seconds: combinationSeconds })
  const control = (
    <label className="flex flex-wrap items-center gap-2">
      {t('combinations.limit')}
      <select
        className="h-11 rounded-md border border-input bg-background px-2 md:h-9 pointer-coarse:h-11"
        value={combinationLimit}
        onChange={(event) =>
          database.discFarming.set({
            combinationLimit: Number(event.target.value),
          })
        }
      >
        {combinationLimits.map((n) => (
          <option value={n} key={n}>
            {n || t('combinations.manual')}
          </option>
        ))}
      </select>
    </label>
  )
  if (phone)
    return (
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="ghost" className="h-11 px-2">
            <SlidersHorizontalIcon />
            {combinationLimit
              ? t('combinations.checks', { count: combinationLimit })
              : t('combinations.manual')}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          collisionPadding={12}
          aria-label={t('combinations.about')}
          className="max-w-[calc(100vw-2rem)] space-y-2 text-sm"
        >
          {control}
          <p className="text-muted-foreground">{hint}</p>
        </PopoverContent>
      </Popover>
    )
  return (
    <div className="flex flex-wrap items-center gap-x-1 gap-y-1">
      {control}
      <InfoButton label={t('combinations.about')} text={hint} />
    </div>
  )
}

/** The chance that a row shows. A finished disc has none, but may be better. */
function shownChance({ primary }: DiscAdvice) {
  return (
    upgradeOdds(primary?.comparison.upgrade)?.chance ??
    (primary?.gain === 'immediate' ? 1 : -1)
  )
}

function DiscReviewList() {
  const { t, i18n } = useTranslation(['disc', 'charNames_gen', 'header'])
  const { database } = useDatabaseContext()
  const { rows } = useDataEntryBase(database.discReviews)
  const hasDiscs = useDataManagerSize(database.discs) > 0
  const { agents } = useDiscWatches()
  const { rules } = useDataEntryBase(database.discFarming)
  const hasRules = rules.some(
    (rule) => rule.enabled && agents.includes(rule.agent)
  )
  const advise = useDiscAdvice()
  const [params, setParams] = useSearchParams()
  const copy = params.get('copy')
  const selected =
    copy === null
      ? undefined
      : rows.find((row) => database.discReviews.copyKey(row) === copy)
  const filter = filters.find((key) => key === params.get('filter')) ?? 'all'
  const [focus, setFocus] = useState<{ key: string; order: string[] }>()
  const focused = focus?.key
  const [showUnmatched, setShowUnmatched] = useState(false)
  const [showIncomplete, setShowIncomplete] = useState(false)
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
        <div className="space-y-2">
          <h2 className="font-display text-3xl text-heading">
            {t('review.empty')}
          </h2>
          <p>{t(hasDiscs ? 'review.sendHint' : 'review.addHint')}</p>
          <Link
            className="inline-flex min-h-11 items-center text-primary underline"
            to="/discs"
          >
            {t('review.openInventory')}
          </Link>
        </div>
      </>
    )
  const matches: { key: string; chance: number; row: ReactNode }[] = []
  const incomplete: ReactNode[] = []
  const unmatched: ReactNode[] = []
  for (const row of selected ? [selected] : rows) {
    const key = database.discReviews.copyKey(row)
    const disc = database.discs.get(row.id)
    if (!disc) continue
    if (!selected && !action && filter !== 'all' && filter !== row.source)
      continue
    const advice = advise(disc)
    // Keep a focused copy visible while checks update its recommendation.
    if (
      !selected &&
      action &&
      focused !== key &&
      !pendingDiscActions(disc, advice).includes(action)
    )
      continue
    const other = !selected && agents.length > 0 && !advice.primary
    const group = !other
      ? undefined
      : advice.verdict === 'noMatch'
        ? unmatched
        : incomplete
    const folded =
      group === unmatched
        ? !showUnmatched
        : group === incomplete && filter !== 'assess' && !showIncomplete
    const item = (
      <ReviewRow
        key={key}
        row={row}
        advice={advice}
        hidden={folded && focused !== key}
        references={references}
        setFocused={setFocused}
      />
    )
    if (group) group.push(item)
    else matches.push({ key, chance: shownChance(advice), row: item })
  }
  // Best first. Rows stay put while the player uses one, and new drops go on top.
  matches.sort((a, b) =>
    focus
      ? focus.order.indexOf(a.key) - focus.order.indexOf(b.key)
      : b.chance - a.chance
  )
  function setFocused(key?: string) {
    setFocus(
      key ? { key, order: matches.map((match) => match.key) } : undefined
    )
  }
  const total = matches.length + incomplete.length + unmatched.length
  // Keep the keyed rows in one list so new results can move a disc without
  // resetting its open details or leveling history.
  const visible = matches.map(({ row }) => row)
  if ((incomplete.length || unmatched.length) && matches.length) {
    visible.unshift(
      <h3 key="matches" className="pb-2 font-semibold text-heading">
        {t('review.matches')} · {matches.length}
      </h3>
    )
  }
  for (const [label, group, open, toggle] of [
    ['incomplete', incomplete, showIncomplete, setShowIncomplete],
    ['unmatched', unmatched, showUnmatched, setShowUnmatched],
  ] as const) {
    if (!group.length) continue
    const title = (
      <>
        {t(`review.${label}`)} · {group.length}
      </>
    )
    visible.push(
      <h3 key={label} className="border-t">
        {filter === 'assess' ? (
          <span className="block py-3 font-semibold">{title}</span>
        ) : (
          <button
            type="button"
            className="flex min-h-11 w-full items-center gap-2 py-3 text-left font-semibold text-heading hover:text-primary"
            aria-expanded={open}
            onClick={() => toggle(!open)}
          >
            <ChevronDownIcon
              aria-hidden
              className={open ? 'size-4' : 'size-4 -rotate-90'}
            />
            {title}
          </button>
        )}
      </h3>,
      ...group
    )
  }
  return (
    <div>
      {stale}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
        <div className="flex flex-wrap items-baseline gap-x-3 text-muted-foreground text-sm">
          <h2 className="font-display text-3xl text-heading">
            {t('header:tabs.review')} · {total}
          </h2>
          {!hasRules && (
            <Link
              to="/discs?view=farming"
              className="inline-flex items-center text-primary underline max-md:min-h-11 pointer-coarse:min-h-11"
            >
              {t(agents.length ? 'advice.setRules' : 'advice.choose')}
            </Link>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm max-sm:grow max-sm:justify-between">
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
          <CombinationLimit />
        </div>
      </div>
      {total ? visible : <p role="status">{t('inventory.noMatches')}</p>}
    </div>
  )
}

function ReviewRow({
  row,
  advice,
  hidden,
  references,
  setFocused,
}: {
  setFocused: (key?: string) => void
  row: DiscReview
  advice: DiscAdvice
  hidden: boolean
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
  const { id, source } = row
  const disc = useDisc(id)
  if (!disc) return null
  const { setKey, slotKey, rarity, level, location, mainStatKey } = disc
  const set = t(`discNames_gen:${setKey}`)
  const slot = t('slotName', { slotKey })
  // Only the accessible name tells identical discs apart.
  const copy = t('duplicateCopy', { number: gearCopyNumber(id) })
  const identity = `${set} · ${slot} · ${copy}`
  return (
    <article
      hidden={hidden}
      onFocus={() => setFocused(database.discReviews.copyKey(row))}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused()
      }}
      aria-label={identity}
      className="grid grid-cols-1 gap-x-6 gap-y-2 border-t py-4 text-sm tabular-nums [overflow-wrap:anywhere] @2xl:grid-cols-[1.2fr_1fr]"
    >
      <div className="flex items-start gap-3">
        <img src={discDefIcon(setKey)} alt="" className="size-12 shrink-0" />
        <div className="min-w-0 space-y-1">
          <h3 className="font-semibold text-heading text-base leading-tight">
            {set} · {slot}
          </h3>
          <p className="text-muted-foreground">
            {t('review.stats', { rank: rarity, level })}
            {source !== 'ambiguous' && (
              <>
                {' '}
                · <span>{t(`review.${source}`)}</span>
              </>
            )}
            {location && (
              <>
                {' '}
                · <EquippedBy agent={location} />
              </>
            )}
          </p>
          <strong className="block text-base text-heading">
            <StatLabel statKey={mainStatKey}>
              {t(`statKey_gen:${mainStatKey}`)} {discMainValue(disc)}
            </StatLabel>
          </strong>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {discSubstats(disc).map(({ key, value, upgrades }) => (
              <span key={key}>
                <StatLabel statKey={key}>
                  {t(`statKey_gen:${key}`)} {value}
                </StatLabel>
                {upgrades > 0 && ` (+${upgrades})`}
              </span>
            ))}
          </div>
          {source === 'ambiguous' && <p>{t('review.ambiguousWarning')}</p>}
          <GameMarks disc={disc} />
          {saved && (
            <p>
              {t('review.saved')} ·{' '}
              {getListFormat(i18n.language, { type: 'unit' }).format(saved)}
            </p>
          )}
        </div>
      </div>
      <Advice
        identity={identity}
        advice={advice}
        disc={disc}
        row={row}
        references={references}
      />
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
