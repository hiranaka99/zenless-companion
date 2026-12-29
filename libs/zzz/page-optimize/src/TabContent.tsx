import { CalcContext } from '@zenless-companion/game-opt/formula-ui'
import {
  ConditionalValuesContext,
  FormulaTextCacheContext,
  SetConditionalContext,
  SheetStructureContext,
} from '@zenless-companion/game-opt/sheet-ui'
import {
  CharacterContext,
  OptConfigContext,
} from '@zenless-companion/zzz/db-ui'
import {
  ResolvedOptTargetContext,
  TeamEntriesContext,
  useResolvedOptTarget,
} from '@zenless-companion/zzz/formula-ui'
import { Activity, memo, type ReactNode, useContext } from 'react'
import { SearchedGearContext } from './Optimize/useSearchedGear'
import { ResultsCoveredContext } from './SettingRow'

/** Activity disconnects subscriptions but can still prerender hidden children.
 * Keep the last visible calculation inputs until the tab resumes. */
export function TabContent({
  active,
  children,
}: {
  active: boolean
  children: ReactNode
}) {
  const setup = useSetupSnapshot()
  return (
    <Activity mode={active ? 'visible' : 'hidden'}>
      <VisibleContent active={active}>{setup(children)}</VisibleContent>
    </Activity>
  )
}

/** Keep the column's height and scroll position while an editor covers it.
 * Search inputs and keyboard shortcuts still use the latest setup outside. */
export function ResultsContent({ children }: { children: ReactNode }) {
  const covered = useContext(ResultsCoveredContext)
  const setup = useSetupSnapshot()
  return <VisibleContent active={!covered}>{setup(children)}</VisibleContent>
}

/** Carry the current search setup through a hidden panel or through the
 * geared Agent's own setup, which can use a different squad and target. */
export function useSetupSnapshot() {
  const shared = useContext(TeamEntriesContext)
  const structure = useContext(SheetStructureContext)
  const calc = useContext(CalcContext)
  const character = useContext(CharacterContext)
  const config = useContext(OptConfigContext)
  const target = useResolvedOptTarget()
  const conditionals = useContext(ConditionalValuesContext)
  const cache = useContext(FormulaTextCacheContext)
  const gear = useContext(SearchedGearContext)
  const setConditional = useContext(SetConditionalContext)
  return (children: ReactNode) => (
    <SearchedGearContext.Provider value={gear}>
      <SetConditionalContext.Provider value={setConditional}>
        <TeamEntriesContext.Provider value={shared}>
          <SheetStructureContext.Provider value={structure}>
            <CalcContext.Provider value={calc}>
              <FormulaTextCacheContext.Provider value={cache}>
                <ConditionalValuesContext.Provider value={conditionals}>
                  <ResolvedOptTargetContext.Provider value={target}>
                    <OptConfigContext.Provider value={config}>
                      <CharacterContext.Provider value={character}>
                        {children}
                      </CharacterContext.Provider>
                    </OptConfigContext.Provider>
                  </ResolvedOptTargetContext.Provider>
                </ConditionalValuesContext.Provider>
              </FormulaTextCacheContext.Provider>
            </CalcContext.Provider>
          </SheetStructureContext.Provider>
        </TeamEntriesContext.Provider>
      </SetConditionalContext.Provider>
    </SearchedGearContext.Provider>
  )
}

const VisibleContent = memo(
  ({ children }: { active: boolean; children: ReactNode }) => children,
  (_, next) => !next.active
)
