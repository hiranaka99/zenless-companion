import { useDataManagerSize } from '@zenless-companion/common/database-ui'
import { publishHeight } from '@zenless-companion/common/ui'
import { shouldShowDevComponents } from '@zenless-companion/common/util'
import { DebugListingsDisplay } from '@zenless-companion/game-opt/formula-ui'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  useCharacterContext,
  useDatabaseContext,
  useTeam,
} from '@zenless-companion/zzz/db-ui'
import { own } from '@zenless-companion/zzz/formula'
import {
  CharacterEditor,
  OptTargetTagRowSxProvider,
} from '@zenless-companion/zzz/formula-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { cn } from 'cn'
import {
  type ComponentProps,
  lazy,
  type ReactNode,
  type RefObject,
  Suspense,
  useCallback,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { AgentHead } from './AgentHead'
import { endAtWindow } from './endAtWindow'
import { UndoEquip } from './Optimize/EquipSession'
import { GearFiltersJump, SearchSettings } from './Optimize/SearchSettings'
import { SearchedGearProvider } from './Optimize/useSearchedGear'
import { type OptTargetHandle, OptTargetRow } from './OptTargetRow'
import { TrackGoal } from './OptTargetRow/TrackGoal'
import { type OptimizeTab, panelId, tabId } from './optimizeSections'
import { EditorSheets } from './SettingRow'
import { SetupProvider } from './SetupProvider'
import { AgentRows, SetupRows } from './SetupRows'
import { TabContent, useSetupSnapshot } from './TabContent'
import { TargetAgentNotice } from './TargetAgentNotice'
import { TargetTile } from './TargetTile'
import { useTargetAgent } from './targetChoice'

const Optimize = lazy(() =>
  import('./Optimize/index.js').then(({ Optimize }) => ({ default: Optimize }))
)
const searchBarRef = publishHeight('--zo-searchbar-h')

/**
 * The settings in a column next to the results. Narrow windows show one of them
 * at a time, below the Agent and the target, which both need. The search button
 * stays in view in either.
 */
export function CharacterOptDisplay({
  wide,
  tab,
  tabs,
  search,
  targetRef,
  openSetup,
}: {
  wide: boolean
  tab: OptimizeTab
  /** Switches between the two, if they aren't next to each other. */
  tabs: ReactNode
  /** The button that starts a search, and why the last one stopped. */
  search: ReactNode
  targetRef: RefObject<OptTargetHandle | null>
  openSetup: (section: string) => void
}) {
  const { key } = useCharacterContext()!
  const [edited, setEdited] = useState<CharacterKey>()
  const editAgent = useCallback(() => setEdited(key), [key])
  const setupShown = wide || tab === 'setup'
  const resultsShown = wide || tab === 'optimize'
  const content = (
    <OptTargetTagRowSxProvider>
      <CharacterEditor
        characterKey={edited}
        onClose={() => setEdited(undefined)}
      />
      {/* The settings have no box on narrow windows, so that the button can
          stay in view below the results too. */}
      <div className="flex flex-col lg:grid lg:grid-cols-[25rem_minmax(0,1fr)] lg:items-start lg:gap-x-12">
        <div
          ref={endAtWindow}
          className="contents lg:sticky lg:top-(--zo-header-h) lg:-mt-6 lg:flex lg:h-[calc(100dvh-var(--zo-header-h,0px))] lg:flex-col"
        >
          <div
            data-opt-settings=""
            className="contents lg:-mr-[1.125rem] lg:-ml-2 lg:block lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:pr-2 lg:pl-2 lg:[scrollbar-gutter:stable] lg:[scrollbar-width:thin]"
          >
            <AgentHead onEdit={editAgent} />
            <div className="border-t">
              <OptTargetRow targetRef={targetRef} />
              <TrackGoal />
            </div>
            <TargetAgentNotice ownSetup={setupShown} targetRef={targetRef} />
            {tabs}
            <VisitedPanel tab={wide ? undefined : 'setup'} active={setupShown}>
              <TabContent active={setupShown}>
                <OwnSetup wide={wide} />
              </TabContent>
            </VisitedPanel>
          </div>
          <div
            ref={searchBarRef}
            className="sticky bottom-0 z-20 order-last -mx-4 space-y-2 border-t bg-background px-4 py-3 empty:hidden md:-mx-8 md:px-8 lg:mx-0 lg:px-0"
          >
            <UndoEquip />
            {search}
          </div>
        </div>
        <Suspense fallback={null}>
          <VisitedPanel
            tab={wide ? undefined : 'optimize'}
            active={resultsShown}
            className="min-w-0 space-y-3 pt-4 pb-8 lg:pt-0"
          >
            <Optimize
              wide={wide}
              active={resultsShown}
              targetRef={targetRef}
              openSetup={openSetup}
            />
          </VisitedPanel>
        </Suspense>
      </div>
      {shouldShowDevComponents && (
        <div className="mt-2">
          <DebugListingsDisplay
            formulasRead={own.listing.formulas}
            buffsRead={own.listing.buffs}
          />
        </div>
      )}
    </OptTargetTagRowSxProvider>
  )
  return (
    <EditorSheets wide={wide}>
      <SearchedGearProvider active={resultsShown}>
        {content}
      </SearchedGearProvider>
    </EditorSheets>
  )
}

/** Keep visited panels mounted so switching tabs never cancels a search. */
function VisitedPanel({
  tab,
  active,
  ...props
}: {
  /** The tab that shows it. None if it is always there. */
  tab?: OptimizeTab
  active: boolean
} & ComponentProps<'div'>) {
  const [visited, setVisited] = useState(active)
  if (active && !visited) setVisited(true)
  if (!active && !visited) return null
  return (
    <div
      hidden={!active}
      {...(tab && {
        id: panelId(tab),
        role: 'tabpanel',
        'aria-labelledby': tabId(tab),
      })}
      {...props}
      onFocusCapture={
        tab
          ? (event) => {
              const node = event.target
              if (
                !event.currentTarget.contains(node) ||
                !node.matches(':focus-visible') ||
                node.tabIndex < 0
              )
                return
              // Native focus scrolling does not account for the sticky tabs or search bar.
              node.scrollIntoView?.({ block: 'nearest' })
            }
          : undefined
      }
      className={cn(
        props.className,
        !active && 'hidden',
        tab &&
          '[&_:focus-visible]:scroll-mt-[calc(var(--zo-header-h,0px)+var(--zo-commandbar-h,0px)+8px)] [&_:focus-visible]:scroll-mb-[calc(var(--zo-searchbar-h,0px)+8px)]'
      )}
    />
  )
}

/** An empty inventory is known even before the phone loads search settings. */
function SetupInventory() {
  const { database } = useDatabaseContext()
  const discs = useDataManagerSize(database.discs)
  const wengines = useDataManagerSize(database.wengines)
  const { t } = useTranslation('page_optimize')
  if (discs && wengines) return null
  return (
    <div role="status" className="space-y-2 border-b py-3">
      {!wengines && (
        <div className="flex flex-wrap items-center gap-2">
          <p>{t('emptyWengines')}</p>
          <Button asChild variant="outline" className="h-11">
            <Link to="/wengines">{t('wengineInventory')}</Link>
          </Button>
        </div>
      )}
      {!discs && (
        <div className="flex flex-wrap items-center gap-2">
          <p>{t('noDiscs')}</p>
          <Button asChild variant="outline" className="h-11">
            <Link to="/discs">{t('discInventory')}</Link>
          </Button>
        </div>
      )}
    </div>
  )
}

/** The setup is always the Agent's own, also while the search uses another. */
function OwnSetup({ wide }: { wide: boolean }) {
  const { t } = useTranslation('page_optimize')
  const searchSetup = useSetupSnapshot()
  const children = (
    <>
      {!wide && <SetupInventory />}
      <TargetTile />
      {wide && (
        <div className="flex items-center justify-between gap-3 pt-2 pb-1">
          <h2 className="font-display text-3xl text-heading">{t('setup')}</h2>
          <GearFiltersJump />
        </div>
      )}
      <SetupRows />
      {wide && searchSetup(<SearchSettings wide />)}
      {wide && (
        <h2 className="pt-6 pb-2 font-display text-3xl text-heading">
          {t('searchSettings.agent')}
        </h2>
      )}
      <AgentRows />
    </>
  )
  const character = useCharacterContext()!
  const used = useTargetAgent()
  const team = useTeam(character.key)
  if (!used || !team) return children
  return (
    <SetupProvider character={character} team={team}>
      {children}
    </SetupProvider>
  )
}
