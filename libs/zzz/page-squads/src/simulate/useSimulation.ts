import type { ZzzDatabase } from '@zenless-companion/zzz/db'
import type {
  AttackingBangboo,
  SearchProgress,
} from '@zenless-companion/zzz/formula'
import {
  type SimulationFailure,
  type SimulationReport,
  type SimulationRequest,
  type SimulationRun,
  startSimulation,
} from '@zenless-companion/zzz/simulation'
import { useCallback, useEffect, useRef, useState } from 'react'

export type SearchOptions = {
  durationMs: number
  tries: number
  /** Only for a squad without a saved one */
  bangboo?: AttackingBangboo
}
export type Outcome = {
  report: SimulationReport
  /** The builds and settings behind it */
  inputs: string
  /** What the player chose for the search */
  options?: SearchOptions
  /** Damage of the same rotation before the gear changed */
  before?: number
}
export type Running = {
  type: SimulationRequest['type']
  progress?: SearchProgress
  total: number
  /** The player doesn't want to wait for the rest */
  finishing?: boolean
}

// A result can take a minute, so it outlasts a visit to another page.
const outcomes = new WeakMap<ZzzDatabase, Map<string, Outcome>>()

/** Runs one simulation at a time, and ends it with the page. */
export function useSimulation(database: ZzzDatabase, squadId: string) {
  const [outcome, setOutcome] = useState(() =>
    outcomes.get(database)?.get(squadId)
  )
  const [running, setRunning] = useState<Running>()
  const [failure, setFailure] = useState<SimulationFailure | 'error'>()
  const run = useRef<SimulationRun>(undefined)

  const cancel = useCallback(() => {
    run.current?.cancel()
    run.current = undefined
    setRunning(undefined)
  }, [])
  useEffect(() => () => run.current?.cancel(), [])

  const start = useCallback(
    async (request: SimulationRequest) => {
      run.current?.cancel()
      setFailure(undefined)
      const { type } = request
      const total = request.type === 'search' ? request.tries : 0
      setRunning({ type, total })
      const inputs = JSON.stringify(request.inputs)
      const own = startSimulation(request, (progress) =>
        setRunning((now) => now && { ...now, progress })
      )
      run.current = own
      let next: Awaited<SimulationRun['result']> | undefined
      try {
        next = await own.result
      } catch (error) {
        console.error(error)
      }
      if (run.current !== own) return
      run.current = undefined
      setRunning(undefined)
      if (!next || 'failure' in next) {
        setFailure(next?.failure ?? 'error')
        return
      }
      const { report } = next
      const saved = outcomes.get(database) ?? new Map<string, Outcome>()
      outcomes.set(database, saved)
      const last = type === 'replay' ? saved.get(squadId) : undefined
      const found: Outcome = last
        ? {
            // The gaps come from the search.
            report: {
              ...report,
              notSimulated: last.report.notSimulated,
              unavailable: last.report.unavailable,
            },
            inputs,
            options: last.options,
            before: last.report.damage,
          }
        : {
            report,
            inputs,
            ...(request.type === 'search' && {
              options: {
                durationMs: request.durationMs,
                tries: request.tries,
                bangboo: request.bangboo,
              },
            }),
          }
      saved.set(squadId, found)
      setOutcome(found)
    },
    [database, squadId]
  )
  const finish = useCallback(() => {
    run.current?.finish()
    setRunning((now) => now && { ...now, finishing: true })
  }, [])
  return { outcome, running, failure, start, finish, cancel }
}
