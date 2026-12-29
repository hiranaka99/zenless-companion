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
  const roster = useMemo(
    () => new Map(characters.map((agent) => [agent.key, agent])),
    [characters]
  )
  const copies = useMemo(() => planWengines(plans, wengines), [plans, wengines])
  const needs = useMemo(
    () =>
      plans.map((plan) =>
        planCost(plan, roster.get(plan.agent), copies.get(plan.agent))
      ),
    [plans, roster, copies]
  )
  const amounts = useMemo(() => (items ? stockOf(items) : {}), [items])
  const materials = useMemo(() => allocate(needs, amounts), [needs, amounts])
  const views = useMemo(
    () =>
      plans.map(
        (plan, i): PlanView => ({
          plan,
          character: roster.get(plan.agent),
          wengine: copies.get(plan.agent),
          materials: materials[i],
        })
      ),
    [plans, roster, copies, materials]
  )
  const total = useMemo(() => totalMaterials(materials), [materials])
  const stock = useMemo(
    (): Stock | undefined => items && { updatedAt },
    [items, updatedAt]
  )
  return { views, total, stock, characters, roster }
}
