import { useDataManagerSize } from '@zenless-companion/common/database-ui'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { cn } from 'cn'
import { CheckIcon, TriangleAlertIcon, XIcon } from 'lucide-react'
import {
  useContext,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
} from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { BlockedReason } from './BlockedReason'
import {
  revealSearchFeedback,
  type SetupSection,
  searchButtonId,
  searchRequirementsId,
} from './optimizeSections'
import type { SearchSnapshot } from './search'
import { TargetChoiceContext } from './targetChoice'
import { useSearch, useSearchState } from './useSearch'

/** Popups that take the keyboard. The editor of a setting is none of them. */
const popups =
  '[data-result-conditionals], [data-slot="dialog-content"], [data-slot="alert-dialog-content"], [data-slot="dropdown-menu-content"]'

/** Starts or cancels the search from anywhere on the page. */
export function SearchButton({
  resultsShown,
  onStart,
  openSetup,
}: {
  /** What a search lacks is listed next to the results. */
  resultsShown: boolean
  onStart: () => void
  openSetup: (section: SetupSection) => void
}) {
  const { t } = useTranslation('page_optimize')
  const search = useSearch()
  const status = useSearchState((state) => state.status)
  const ready = useSearchState((state) => state.ready)
  const running = status === 'running'
  const canRepeat = useSearchState(
    ({ current, results }) => current && !!results?.count && !results.partial
  )
  const repeat = resultsShown && canRepeat
  const percent = useSearchState(progressPercent)
  // Otherwise starting shows the results, and with them what is missing.
  const { database } = useDatabaseContext()
  const discs = useDataManagerSize(database.discs)
  const wengines = useDataManagerSize(database.wengines)
  const disabled =
    !running && (resultsShown ? ready === false : !discs || !wengines)
  const attempted = useRef(false)
  function start() {
    // On Setup, the results panel still has to load and check its inputs.
    attempted.current = !resultsShown || ready === undefined
    onStart()
  }

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.key !== 'Enter' ||
      !(event.ctrlKey || event.metaKey) ||
      event.isComposing ||
      event.repeat ||
      document.querySelector(popups)
    )
      return
    event.preventDefault()
    event.stopPropagation()
    if (running || disabled) return
    // Number fields save on blur. Search with the value that is on screen, so
    // render it first. Otherwise it would count as an edit and stop the search.
    const focused = document.activeElement
    if (
      focused instanceof HTMLInputElement ||
      focused instanceof HTMLTextAreaElement
    ) {
      flushSync(() => focused.blur())
      focused.focus({ preventScroll: true })
    }
    start()
  })
  useEffect(() => {
    // Capture it before a focused button treats Enter as a click.
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [])

  // Follow an attempted search to its remedy, even on touch browsers that
  // never focus a tapped button. Editing a filter should keep focus there.
  useLayoutEffect(() => {
    if (!resultsShown || ready === undefined) return
    if (disabled && attempted.current) {
      const requirements = document.getElementById(searchRequirementsId)
      if (requirements) revealSearchFeedback(requirements, true)
    }
    attempted.current = false
  }, [disabled, resultsShown, ready])

  const hintId = useId()
  return (
    <>
      {running && (
        // The results have the progress in words.
        <div aria-hidden className="h-1 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full bg-primary transition-[width] duration-200 motion-reduce:transition-none"
            style={{ width: `${percent ?? 0}%` }}
          />
        </div>
      )}
      <Button
        id={searchButtonId}
        variant={running || repeat ? 'outline' : 'default'}
        aria-keyshortcuts={
          disabled || running ? undefined : 'Control+Enter Meta+Enter'
        }
        aria-describedby={running ? undefined : hintId}
        disabled={disabled}
        onClick={running ? search.cancel : start}
        className="h-12 w-full font-semibold text-base"
      >
        {t(
          running
            ? 'cancel'
            : status === 'failed'
              ? 'retry'
              : repeat
                ? 'runAgain'
                : 'opt'
        )}
      </Button>
      {disabled ? (
        <BlockedReason id={hintId} openSetup={openSetup} />
      ) : (
        <p
          id={hintId}
          // Keep its room, so that the settings above stay in place.
          className={cn(
            'hidden text-center text-muted-foreground text-sm lg:block',
            running && 'invisible'
          )}
        >
          {t('optShortcut')}
        </p>
      )}
    </>
  )
}

function progressPercent({ progress }: SearchSnapshot) {
  // Rounding down keeps 100% for a finished search. The total comes later.
  if (!progress?.total) return undefined
  const { computed, skipped, total } = progress
  return Math.floor(((computed + skipped) / total) * 100)
}

type ResultsNews = {
  /** Whether the results are behind the other tab. */
  hidden: boolean
  /** Results from before the player last changed tabs, which are no news. */
  seen: SearchSnapshot['results']
}

const useNewResultCount = ({ hidden, seen }: ResultsNews) =>
  useSearchState(({ results }) =>
    hidden && results !== seen ? results?.count : undefined
  )

/** Names the results tab, with the progress of a search behind it. */
export function ResultsTabLabel(props: ResultsNews) {
  const { t } = useTranslation('page_optimize')
  const running = useSearchState((state) => state.status === 'running')
  const percent = useSearchState(progressPercent)
  const found = useNewResultCount(props)
  return (
    <span className="inline-flex items-center gap-1.5">
      {t('optTab')}
      {running && (
        <strong className="tabular-nums">
          {percent === undefined ? '…' : `${percent}%`}
        </strong>
      )}
      {found !== undefined && (
        <CheckIcon
          role="img"
          aria-label={t('buildsFound', { count: found })}
          className="text-positive"
        />
      )}
    </span>
  )
}

/** Announces the end of a search that ran behind the Setup tab. */
export function SearchFinished(props: ResultsNews) {
  const { t } = useTranslation('page_optimize')
  const found = useNewResultCount(props)
  return (
    <span role="status" className="sr-only">
      {found !== undefined && t('buildsFound', { count: found })}
    </span>
  )
}

/** Says why a running search ended. The edit can come from either tab. */
export function SearchStopped({ onStart }: { onStart: () => void }) {
  const { t } = useTranslation(['page_optimize', 'ui', 'charNames_gen'])
  const search = useSearch()
  const reason = useSearchState((state) => state.stopped)
  const agent = useSearchState((state) => state.stoppedFor)
  const { issue } = useContext(TargetChoiceContext)
  if (!reason) return null
  return (
    <div role="alert" className="flex items-start gap-2 text-sm">
      <TriangleAlertIcon
        aria-hidden
        className="mt-3 size-4 shrink-0 text-destructive"
      />
      <p className="min-w-0 flex-1 py-2.5">
        {agent
          ? t(`searchStoppedFor.${reason}`, {
              agent: t(`charNames_gen:${agent}`),
            })
          : t(`searchStopped.${reason}`)}
      </p>
      {/* The page says what a search needs then. */}
      {!issue && (
        <Button
          variant="outline"
          onClick={onStart}
          className="h-11 lg:mt-1 lg:h-8"
        >
          {t('restartSearch')}
        </Button>
      )}
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('ui:close')}
        onClick={search.cancel}
        className="size-11 lg:mt-1 lg:size-8"
      >
        <XIcon />
      </Button>
    </div>
  )
}
