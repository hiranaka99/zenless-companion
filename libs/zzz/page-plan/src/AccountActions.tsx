import type { OptimizationGoal } from '@zenless-companion/zzz/db'
import {
  createContext,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  useContext,
  useLayoutEffect,
  useState,
} from 'react'
import type { planSteps } from './planSteps'
import type { ReplacementExample } from './replacement'
import { usePlans } from './usePlans'

type Copies = Map<OptimizationGoal, string>
type FarmAction = ReplacementExample | ReturnType<typeof planSteps>[number]
export type FarmActions = Map<OptimizationGoal, FarmAction>
export const ActionContext = createContext<{
  claims?: number
  plans: ReturnType<typeof usePlans>
  goals: OptimizationGoal[]
  copies: Copies
  publish: Dispatch<SetStateAction<Copies>>
  actions: FarmActions
  suggest: Dispatch<SetStateAction<FarmActions>>
} | null>(null)

/** Allocate stock once and share physical copies in goal priority order. */
export function AccountActions({
  claims,
  goals,
  children,
}: {
  claims?: number
  goals: OptimizationGoal[]
  children: ReactNode
}) {
  const plans = usePlans()
  const [copies, publish] = useState<Copies>(() => new Map())
  const [actions, suggest] = useState<FarmActions>(() => new Map())
  return (
    <ActionContext.Provider
      value={{ claims, plans, goals, copies, publish, actions, suggest }}
    >
      {children}
    </ActionContext.Provider>
  )
}

export function useSuggestion<T>(
  publish: Dispatch<SetStateAction<Map<OptimizationGoal, T>>> | undefined,
  goal: OptimizationGoal,
  value?: T
) {
  useLayoutEffect(() => {
    if (!publish || value === undefined) return
    publish((old) => new Map(old).set(goal, value))
    return () =>
      publish((old) => {
        const next = new Map(old)
        next.delete(goal)
        return next
      })
  }, [goal, value, publish])
}

/** Mount only alongside the current farm action, never for a superseded example. */
export function ShareFarmAction({
  goal,
  action,
}: {
  goal: OptimizationGoal
  action: FarmAction
}) {
  useSuggestion(useContext(ActionContext)!.suggest, goal, action)
  return null
}

export function useDiscPriority(goal: OptimizationGoal, id?: string) {
  const { goals, copies, publish } = useContext(ActionContext)!
  useSuggestion(publish, goal, id)
  if (!id) return
  return goals
    .slice(0, goals.indexOf(goal))
    .find((other) => copies.get(other) === id)
}
