import { useDataManagerSize } from '@zenless-companion/common/database-ui'
import {
  useDatabaseContext,
  useInventoryLocked,
} from '@zenless-companion/zzz/db-ui'
import {
  useResolvedOptTarget,
  useZzzCalcContext,
} from '@zenless-companion/zzz/formula-ui'
import { cn } from 'cn'
import { ChevronRightIcon, TriangleAlertIcon } from 'lucide-react'
import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { SearchedGearContext } from './Optimize/useSearchedGear'
import {
  openSetting,
  revealSearchFeedback,
  type SetupSection,
  searchRequirementsId,
} from './optimizeSections'
import { TargetChoiceContext } from './targetChoice'

type Blocker = {
  text: string
  /** Where the player can change it: another page, or something on this one. */
  remedy: string | (() => void)
}

/** The page explains what a target needs, with the ways to get there. */
function showRequirements() {
  const requirements = document.getElementById(searchRequirementsId)
  if (requirements) revealSearchFeedback(requirements, true)
}

/** In the order of `SearchRequirements`, which has the details. */
function useBlockers(openSetup: (section: SetupSection) => void): Blocker[] {
  const { t } = useTranslation('page_optimize')
  const { database } = useDatabaseContext()
  const ownsDiscs = !!useDataManagerSize(database.discs)
  const ownsWengines = !!useDataManagerSize(database.wengines)
  const locked = useInventoryLocked()
  const { issue } = useContext(TargetChoiceContext)
  const { ref, available } = useResolvedOptTarget()
  const calc = useZzzCalcContext()
  // Missing on Setup in narrow windows, where only an empty inventory blocks.
  const gear = useContext(SearchedGearContext)

  if (issue) return [{ text: t('blocked.target'), remedy: showRequirements }]
  const blockers: Blocker[] = []
  const add = (text: string, remedy: Blocker['remedy']) =>
    blockers.push({ text, remedy })

  if (gear && (!available || !calc))
    add(t(ref ? 'blocked.target' : 'blocked.noTarget'), showRequirements)

  if (!ownsWengines) add(t('blocked.noWengines'), '/wengines')
  else if (gear?.widenWengine) {
    const setting = gear.widenWengine
    add(
      t(
        setting === 'keepGear'
          ? 'blocked.wengineWorn'
          : 'blocked.wengineFilters'
      ),
      () => openSetting(setting)
    )
  } else if (gear && !gear.eligible.wengines.length)
    add(t('blocked.noWengineEquipped'), () =>
      // The game decides what is equipped then, but a search can still pick one.
      locked ? openSetting('wengine') : openSetup('eq')
    )

  const inSlots = (slots: readonly string[]) => ({
    count: slots.length,
    slots: slots.join(', '),
  })
  if (!ownsDiscs) add(t('blocked.noDiscs'), '/discs')
  else if (gear?.absent.length)
    add(t('blocked.noDiscsInSlots', inSlots(gear.absent)), '/discs')
  if (gear?.widen) {
    const setting = gear.widen
    add(
      t(
        setting === 'keepGear' ? 'blocked.discsWorn' : 'blocked.discFilters',
        inSlots(gear.excluded)
      ),
      () => openSetting(setting)
    )
  }
  return blockers
}

const style = cn(
  // Wide windows have the room of the shortcut, which a taller line would move.
  'relative mx-auto flex min-h-11 w-fit max-w-full items-center gap-1.5 rounded-sm text-left text-sm lg:min-h-5',
  'lg:after:absolute lg:after:-inset-x-2 lg:after:-inset-y-1.5',
  'outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring'
)

/** Says below the search button why it is off, and leads to what to change. */
export function BlockedReason({
  id,
  openSetup,
}: {
  id: string
  openSetup: (section: SetupSection) => void
}) {
  const { t } = useTranslation('page_optimize')
  const [first, ...others] = useBlockers(openSetup)
  // Keeps the room while the page is still finding out.
  if (!first) return <div className="hidden h-5 lg:block" />
  const content = (
    <>
      <TriangleAlertIcon
        aria-hidden
        className="size-4 shrink-0 text-destructive"
      />
      <span className="min-w-0">
        {first.text}
        {!!others.length && (
          <span className="text-muted-foreground">
            {' '}
            {t('blocked.more', { count: others.length })}
          </span>
        )}
      </span>
      <ChevronRightIcon
        aria-hidden
        className="size-4 shrink-0 text-muted-foreground"
      />
    </>
  )
  return (
    <div data-search-blocked="">
      {typeof first.remedy === 'string' ? (
        <Link id={id} to={first.remedy} className={style}>
          {content}
        </Link>
      ) : (
        <button id={id} type="button" onClick={first.remedy} className={style}>
          {content}
        </button>
      )}
    </div>
  )
}
