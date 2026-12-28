import { shouldShowDevComponents } from '@zenless-companion/common/util'
import { DebugListingsDisplay } from '@zenless-companion/game-opt/formula-ui'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { useCharacterContext, useTeam } from '@zenless-companion/zzz/db-ui'
import { own } from '@zenless-companion/zzz/formula'
import {
  CharacterEditor,
  OptTargetTagRowSxProvider,
} from '@zenless-companion/zzz/formula-ui'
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
import { AgentHead } from './AgentHead'
import { UndoEquip } from './Optimize/EquipSession'
import { SearchSettings } from './Optimize/SearchSettings'
import { type OptTargetHandle, OptTargetRow } from './OptTargetRow'
import { type OptimizeTab, panelId, tabId } from './optimizeSections'
import { SectionHeading } from './SectionHeading'
import { SetupProvider } from './SetupProvider'
import { AgentRows, SetupRows } from './SetupRows'
import { TabContent } from './TabContent'
import { TargetAgentNotice } from './TargetAgentNotice'
import { TargetTile } from './TargetTile'
import { useTargetAgent } from './targetChoice'

const Optimize = lazy(() =>
  import('./Optimize/index.js').then(({ Optimize }) => ({ default: Optimize }))
)

const buildsHeading = <SectionHeading title="builds" />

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
  return (
    <OptTargetTagRowSxProvider>
      <CharacterEditor
        characterKey={edited}
        onClose={() => setEdited(undefined)}
      />
      {/* The settings have no box on narrow windows, so that the button can
          stay in view below the results too. */}
      <div className="flex flex-col lg:grid lg:grid-cols-[25rem_minmax(0,1fr)] lg:items-start lg:gap-x-12">
        <div className="contents lg:sticky lg:top-(--zo-header-h) lg:-mt-6 lg:flex lg:h-[calc(100dvh-var(--zo-header-h,0px))] lg:flex-col">
          <div className="contents lg:-mr-[1.125rem] lg:-ml-2 lg:block lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:pr-2 lg:pl-2 lg:[scrollbar-gutter:stable] lg:[scrollbar-width:thin]">
            <AgentHead onEdit={editAgent} />
            <div className="border-t">
              <OptTargetRow targetRef={targetRef} />
            </div>
            <TargetAgentNotice
              ownSetup={!wide && tab === 'setup'}
              targetRef={targetRef}
            />
            {tabs}
            <VisitedPanel tab={wide ? undefined : 'setup'} active={setupShown}>
              <TabContent active={setupShown}>
                {wide && <UnusedSetup />}
                <OwnSetup>
                  <TargetTile />
                  <SetupRows />
                </OwnSetup>
                {wide && <SearchSettings />}
                <OwnSetup>
                  <AgentRows onEditAgent={editAgent} />
                </OwnSetup>
              </TabContent>
            </VisitedPanel>
          </div>
          <div className="sticky bottom-0 z-20 order-last -mx-4 space-y-2 border-t bg-background px-4 py-3 empty:hidden md:-mx-8 md:px-8 lg:mx-0 lg:px-0">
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
            {/* Its messages lead to these settings, so they share a tab. */}
            {!wide && (
              <TabContent active={resultsShown}>
                <SearchSettings />
              </TabContent>
            )}
            <Optimize
              active={resultsShown}
              buildsHeading={buildsHeading}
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
      className={cn(props.className, !active && 'hidden')}
    />
  )
}

/** Next to results that it has no effect on. Tabs say so above it. */
function UnusedSetup() {
  const { t } = useTranslation(['page_optimize', 'charNames_gen'])
  const { key } = useCharacterContext()!
  const used = useTargetAgent()
  if (!used) return null
  return (
    <p className="border-t py-3 text-muted-foreground text-sm">
      {t('targetAgent.unusedSetup', {
        agent: t(`charNames_gen:${used}`),
        geared: t(`charNames_gen:${key}`),
      })}
    </p>
  )
}

/** The setup is always the Agent's own, also while the search uses another. */
function OwnSetup({ children }: { children: ReactNode }) {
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
