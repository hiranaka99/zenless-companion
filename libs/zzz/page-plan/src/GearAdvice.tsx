import { useStableValue } from '@zenless-companion/common/react-util'
import type { BuildGear, OptimizationGoal } from '@zenless-companion/zzz/db'
import {
  useCharacterContext,
  useDatabaseContext,
} from '@zenless-companion/zzz/db-ui'
import { type ReactNode, useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ActionContext, useSuggestion } from './AccountActions'
import type { ReplacementExample } from './replacement'

/** One line. A name that is cut off is still whole for a screen reader. */
export const actionLink =
  'block truncate rounded-sm py-3 font-semibold text-primary underline underline-offset-4 hover:text-heading md:py-1'

export function gearKeys({ discIds, wengineId }: BuildGear) {
  const keys = Object.values(discIds).flatMap((id) =>
    id ? [`disc:${id}`] : []
  )
  if (wengineId) keys.push(`engine:${wengineId}`)
  return keys
}

// Only the other five discs and W-Engine exist in inventory.
export function exampleKeys({ companions, wengine }: ReplacementExample) {
  return [...companions.map((d) => `disc:${d.id}`), `engine:${wengine.id}`]
}

export function useProposalGear(goal: OptimizationGoal) {
  const character = useCharacterContext()!
  const {
    plans: { views },
    goals,
    copies,
  } = useContext(ActionContext)!
  const view = views.find((view) => view.plan.agent === goal.agent)
  function fixed(planned: boolean, disc?: { slotKey: string; id: string }) {
    return gearKeys({
      discIds: disc
        ? { ...character.equippedDiscs, [disc.slotKey]: disc.id }
        : character.equippedDiscs,
      wengineId:
        planned && view?.plan.wengine
          ? view.wengine?.id
          : character.equippedWengine,
    })
  }
  function conflict(keys: string[]) {
    for (const other of goals) {
      if (other === goal) break
      const used = copies.get(other)
      const key = used && keys.find((key) => used.includes(key))
      if (key)
        return {
          agent: other.agent,
          disc: key.startsWith('disc:'),
          id: key.slice(key.indexOf(':') + 1),
        }
    }
    return undefined
  }
  return { fixed, conflict }
}

/** Publish only the visible recommendation. An unresolved conflict cannot
 * reserve more items or promote a farming task for a lower-priority goal. */
export function GearAdvice({
  goal,
  keys,
  to,
  children,
}: {
  goal: OptimizationGoal
  keys: string[]
  to: string
  children: ReactNode
}) {
  const { t } = useTranslation(['page_plan', 'charNames_gen', 'discNames_gen'])
  const { database } = useDatabaseContext()
  const { publish } = useContext(ActionContext)!
  const { conflict } = useProposalGear(goal)
  const previous = conflict(keys)
  useSuggestion(
    publish,
    goal,
    useStableValue(previous || !keys.length ? undefined : keys)
  )
  if (!previous) return children
  const disc = previous.disc && database.discs.get(previous.id)
  return (
    <Link className={actionLink} to={to}>
      {t('nextAction.reserved', {
        agent: t(`charNames_gen:${previous.agent}`),
        piece: disc
          ? t('gearComparison.disc', {
              slot: disc.slotKey,
              set: t(`discNames_gen:${disc.setKey}`),
            })
          : previous.disc
            ? t('discCompare.disc')
            : previous.id,
      })}
    </Link>
  )
}
