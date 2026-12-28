import {
  useDataEntryBase,
  useDataManagerValues,
} from '@zenless-companion/common/database-ui'
import type {
  ICachedCharacter,
  ICachedWengine,
  UpgradePlan,
} from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { useMemo } from 'react'
import {
  allocate,
  type Material,
  planCost,
  planWengines,
  stockOf,
  totalMaterials,
} from './costs'

export type PlanView = {
  plan: UpgradePlan
  /** Missing for an Agent outside the roster. */
  character?: ICachedCharacter
  /** The copy that the plan raises, if there is one. */
  wengine?: ICachedWengine
  materials: Material[]
}
/** When the game last sent the items. Missing if they aren't known. */
export type Stock = { updatedAt?: number }

export function usePlans() {
  const { database } = useDatabaseContext()
  const plans = useDataEntryBase(database.plans, ({ plans }) => plans)
  const characters = useDataManagerValues(database.chars)
  const wengines = useDataManagerValues(database.wengines)
  const items = useDataEntryBase(database.accountData, ({ items }) => items)
  const updatedAt = useDataEntryBase(
    database.accountData,
    ({ updatedAt }) => updatedAt
  )
  return useMemo(() => {
    const roster = new Map(characters.map((agent) => [agent.key, agent]))
    const copies = planWengines(plans, wengines)
    const materials = allocate(
      plans.map((plan) =>
        planCost(plan, roster.get(plan.agent), copies.get(plan.agent))
      ),
      items ? stockOf(items) : {}
    )
    const views = plans.map(
      (plan, i): PlanView => ({
        plan,
        character: roster.get(plan.agent),
        wengine: copies.get(plan.agent),
        materials: materials[i],
      })
    )
    const stock: Stock | undefined = items && { updatedAt }
    return { views, total: totalMaterials(materials), stock }
  }, [plans, characters, wengines, items, updatedAt])
}
