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
import { usePlans } from './usePlans'

type Copies = Map<OptimizationGoal, string>
export const ActionContext = createContext<{
  plans: ReturnType<typeof usePlans>
  goals: OptimizationGoal[]
  copies: Copies
  publish: Dispatch<SetStateAction<Copies>>
} | null>(null)

/** Allocate stock once and share physical copies in goal priority order. */
export function AccountActions({
  goals,
  children,
}: {
  goals: OptimizationGoal[]
  children: ReactNode
}) {
  const plans = usePlans()
  const [copies, publish] = useState<Copies>(() => new Map())
  return (
    <ActionContext.Provider value={{ plans, goals, copies, publish }}>
      {children}
    </ActionContext.Provider>
  )
}

export function useDiscPriority(goal: OptimizationGoal, id?: string) {
  const { goals, copies, publish } = useContext(ActionContext)!
  useLayoutEffect(() => {
    if (!id) return
    publish((old) => new Map(old).set(goal, id))
    return () =>
      publish((old) => {
        const next = new Map(old)
        next.delete(goal)
        return next
      })
  }, [goal, id, publish])
  if (!id) return
  return goals
    .slice(0, goals.indexOf(goal))
    .find((other) => copies.get(other) === id)
}
