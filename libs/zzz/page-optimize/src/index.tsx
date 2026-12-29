import { publishHeight } from '@zenless-companion/common/ui'
import { shouldShowDevComponents } from '@zenless-companion/common/util'
import { DebugReadProvider } from '@zenless-companion/game-opt/formula-ui'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { defaultTeam } from '@zenless-companion/zzz/db'
import {
  useCharacter,
  useDatabaseContext,
  useTeam,
} from '@zenless-companion/zzz/db-ui'
import { ValidatedTeams } from '@zenless-companion/zzz/db-ui/validated-teams'
import { registerEnglish } from '@zenless-companion/zzz/i18n'
import '@zenless-companion/zzz/i18n/routes'
import { ThemeProvider } from '@mui/material'
import { Tabs, TabsList, TabsTrigger } from '@zenless-companion/zzz/kit/tabs'
import {
  type BuildSolver,
  createBuildSolver,
} from '@zenless-companion/zzz/solver'
import { GearMoveProvider } from '@zenless-companion/zzz/ui/gear-move'
import { NotFound } from '@zenless-companion/zzz/ui/not-found'
import {
  memo,
  type ReactNode,
  startTransition,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import page_optimize from '../../localization/assets/locales/en/page_optimize.json'
import { AddAgent, AgentChoice } from './AgentChoice'
import { CharacterOptDisplay } from './CharacterOptDisplay'
import { EnemyPickSession } from './Enemy/EnemyPickSession'
import { EquipSession } from './Optimize/EquipSession'
import type { OptTargetHandle } from './OptTargetRow'
import {
  focusSelectedTab,
  type OptimizeTab,
  openSetting,
  panelId,
  tabId,
} from './optimizeSections'
import { optimizeTheme } from './optimizeTheme'
import {
  ResultsTabLabel,
  SearchButton,
  SearchFinished,
  SearchStopped,
} from './SearchControls'
import { SetupProvider } from './SetupProvider'
import { createSearch, type SearchSnapshot } from './search'
import { TargetChoiceContext, useTargetChoice } from './targetChoice'
import { useWide } from './useMedia'
import { SearchContext } from './useSearch'
import { useShownAgent } from './useShownAgent'

registerEnglish({ page_optimize })

type OpenAgent = {
  solver: BuildSolver
  characterKey: CharacterKey
  tab: OptimizeTab
  setTab: (tab: OptimizeTab) => void
}

const OptimizePageContent = memo(function OptimizePageContent({
  solver,
  characterKey,
  tab,
  setTab,
}: OpenAgent) {
  const { database } = useDatabaseContext()
  const search = useMemo(
    () => createSearch({ database, characterKey, solver }),
    [database, characterKey, solver]
  )
  // A search ends when the player switches agent or leaves the page. A layout
  // effect would also end it while a newly equipped piece loads its sheet.
  useEffect(() => search.cancel, [search])
  // Here, as the panel with the inputs isn't on the page then.
  const blocked = !!useContext(TargetChoiceContext).issue
  useLayoutEffect(() => search.setBlocked(blocked), [search, blocked])
  const [seen, setSeen] = useState<SearchSnapshot['results']>()
  const wide = useWide()
  const destination = useRef<string>(undefined)
  function changeTab(tab: OptimizeTab) {
    setSeen(search.get().results)
    startTransition(() => setTab(tab))
  }
  function startSearch() {
    search.start()
    setTab('optimize')
  }
  function openSetup(section: string) {
    if (wide || tab === 'setup') return openSetting(section)
    destination.current = section
    changeTab('setup')
  }
  useEffect(() => {
    if (tab === 'setup' && destination.current) openSetting(destination.current)
    destination.current = undefined
  }, [tab])
  const targetRef = useRef<OptTargetHandle>(null)
  // What a search finds is no news where the results always show.
  const news = { hidden: !wide && tab === 'setup', seen }
  return (
    <SearchContext.Provider value={search}>
      <SearchFinished {...news} />
      <EnemyPickSession characterKey={characterKey}>
        <CharacterOptDisplay
          key={characterKey}
          wide={wide}
          tab={tab}
          tabs={
            !wide && (
              <OptimizeTabs tab={tab} onChange={changeTab}>
                <ResultsTabLabel {...news} />
              </OptimizeTabs>
            )
          }
          search={
            <>
              <SearchStopped onStart={startSearch} />
              <SearchButton
                resultsShown={wide || tab === 'optimize'}
                onStart={startSearch}
              />
            </>
          }
          targetRef={targetRef}
          openSetup={openSetup}
        />
      </EnemyPickSession>
    </SearchContext.Provider>
  )
})

const allTabs = ['setup', 'optimize'] as const
// The tabs occupy the command bar's place below the header on narrow windows.
const tabsRef = publishHeight('--zo-commandbar-h')

function OptimizeTabs({
  tab,
  onChange,
  children,
}: {
  tab: OptimizeTab
  onChange: (tab: OptimizeTab) => void
  /** The label of the results. */
  children: ReactNode
}) {
  const { t } = useTranslation('page_optimize')
  return (
    <Tabs
      ref={tabsRef}
      value={tab}
      // Showing a tab can take a moment, so the arrow keys only move to it.
      activationMode="manual"
      onValueChange={(next) => onChange(next as OptimizeTab)}
      className="sticky top-(--zo-header-h) z-20 -mx-4 border-y bg-background px-4 md:-mx-8 md:px-8"
    >
      <TabsList variant="line" className="h-12! w-full justify-start gap-4 p-0">
        {allTabs.map((key) => (
          <TabsTrigger
            key={key}
            value={key}
            id={tabId(key)}
            aria-controls={panelId(key)}
            // Assistive tech sends a click without the press that Radix waits for.
            onClick={() => key !== tab && onChange(key)}
            className="flex-none px-1 text-base after:bottom-0!"
          >
            {key === 'setup' ? t('setup') : children}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}

export default function PageOptimize() {
  const { database } = useDatabaseContext()
  const shown = useShownAgent()
  return <OptimizeSession key={database.dbIndex} {...shown} />
}

function OptimizeSession({ agent, owned }: ReturnType<typeof useShownAgent>) {
  // A database session owns the idle pool. Each Agent owns only the
  // Search or limit check it currently has in flight.
  const [solver] = useState(() => createBuildSolver())
  useEffect(() => solver.cancel, [solver])
  const [tab, setTab] = useState<OptimizeTab>('setup')
  return (
    <GearMoveProvider agent={agent ?? undefined} onFocusLost={focusSelectedTab}>
      {/* Like the open tab, on the outside to stay while new data is checked. */}
      <EquipSession agent={agent ?? undefined}>
        {agent === null ? (
          <NotFound agent />
        ) : !agent ? (
          <AgentChoice />
        ) : owned ? (
          <ValidatedTeams>
            <OptimizeWorkspace
              solver={solver}
              characterKey={agent}
              tab={tab}
              setTab={setTab}
            />
          </ValidatedTeams>
        ) : (
          <AddAgent characterKey={agent} />
        )}
      </EquipSession>
    </GearMoveProvider>
  )
}

function OptimizeWorkspace({ solver, characterKey, tab, setTab }: OpenAgent) {
  const character = useCharacter(characterKey)
  const savedTeam = useTeam(characterKey)
  const ownTeam = savedTeam ?? defaultTeam(characterKey)
  const { agent, issue, team } = useTargetChoice(characterKey, ownTeam)
  const choice = useMemo(() => ({ agent, issue }), [agent, issue])
  useEffect(() => {
    if (!savedTeam) setTab('setup')
  }, [characterKey, savedTeam, setTab])
  const content = (
    <OptimizePageContent
      solver={solver}
      characterKey={characterKey}
      tab={tab}
      setTab={setTab}
    />
  )

  return (
    <>
      {character && team && (
        <TargetChoiceContext.Provider value={choice}>
          <SetupProvider character={character} team={team}>
            <ThemeProvider theme={optimizeTheme}>
              {shouldShowDevComponents ? (
                <DebugReadProvider>{content}</DebugReadProvider>
              ) : (
                content
              )}
            </ThemeProvider>
          </SetupProvider>
        </TargetChoiceContext.Provider>
      )}
    </>
  )
}
