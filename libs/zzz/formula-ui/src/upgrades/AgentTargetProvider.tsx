import { notEmpty } from '@zenless-companion/common/util'
import { CalcContext, TagContext } from '@zenless-companion/game-opt/formula-ui'
import { isWengineKey } from '@zenless-companion/zzz/consts'
import { type FormulaRef, isMember } from '@zenless-companion/zzz/formula'
import { type ReactNode, useMemo } from 'react'
import { agentTag } from '../agentCalculator'
import { loadMemberSheets } from '../teamSheets'
import type { AgentCheck, AgentUpgrades } from './agentChecks'

type TargetHits = { hits: readonly { ref?: FormulaRef }[] }

/**
 * Loads the sheets with the names of a target's hits.
 * @returns undefined if all of them are loaded
 */
export function loadTargetNames({
  hits,
}: TargetHits): Promise<unknown> | undefined {
  const sheets = [
    ...new Set(hits.map(({ ref }) => ref?.sheet).filter(notEmpty)),
  ]
  const members = new Set(sheets.filter(isMember))
  // The triggering Agent lists Cat’s Gaze, but Sunna supplies its title.
  if (hits.some(({ ref }) => ref?.name === 'catsGaze')) members.add('Sunna')
  return loadMemberSheets([...members], sheets.filter(isWengineKey))
}

/**
 * Lets the name of an Agent's target render outside of that Agent's pages.
 * Suspends until the texts of its hits' sheets are loaded.
 */
export function AgentTargetProvider({
  agent: { check, target, calc },
  children,
}: {
  agent: Pick<AgentUpgrades, 'calc'> & {
    target: TargetHits
    check: Pick<AgentCheck, 'key'>
  }
  children: ReactNode
}) {
  const tag = useMemo(() => agentTag(check.key), [check.key])
  const pending = loadTargetNames(target)
  if (pending) throw pending
  return (
    <TagContext.Provider value={tag}>
      <CalcContext.Provider value={calc ?? null}>
        {children}
      </CalcContext.Provider>
    </TagContext.Provider>
  )
}
