import type { CharacterKey } from '@zenless-companion/zzz/consts'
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
import { useSyncExternalStore } from 'react'
import { hiddenAtFirst, type Layer } from './filters'

export const searches = { quick: 40, thorough: 120 }
export type SearchOptions = {
  durationMs: number
  tries: number
  /** Only for a squad without a saved one */
  bangboo?: AttackingBangboo
}
export type Outcome = {
  report: SimulationReport
  inputs: string
  options: SearchOptions
  stoppedEarly: boolean
  settingsOf: CharacterKey
  hasBangboo: boolean
  /** Damage of the same rotation before the gear changed */
  before?: number
}
export type Running = {
  type: SimulationRequest['type']
  progress?: SearchProgress
  total: number
  finishing?: boolean
}
type State = {
  draft: SearchOptions
  /** What the timeline leaves out, also for the next result */
  hidden: readonly Layer[]
  outcome?: Outcome
  running?: Running
  failure?: SimulationFailure | 'error'
}

// The worker belongs to the squad, so a visit to Optimize only detaches the view.
function simulationSession() {
  let state: State = {
    draft: {
      durationMs: 120000,
      tries: searches.thorough,
      // The most common one in the recorded fights
      bangboo: 'UltraJake',
    },
    hidden: hiddenAtFirst,
  }
  let run: SimulationRun | undefined
  const listeners = new Set<() => void>()
  function update(patch: Partial<State>) {
    state = { ...state, ...patch }
    for (const notify of listeners) notify()
  }
  async function start(request: SimulationRequest) {
    if (run) return
    const { type, inputs } = request
    const last = state.outcome
    const options = state.draft
    // Builds may change while this search is running in the background.
    const result = {
      inputs: JSON.stringify(inputs),
      settingsOf: inputs.agent.character.key,
      hasBangboo: !!(inputs.squad.bangboo ?? request.bangboo),
    }
    const total = request.type === 'search' ? request.tries : 0
    update({ failure: undefined, running: { type, total } })
    let own: SimulationRun | undefined
    try {
      own = startSimulation(request, (progress) => {
        if (state.running && run === own)
          update({ running: { ...state.running, progress } })
      })
      run = own
      const next = await own.result
      if (run !== own) return
      run = undefined
      if ('failure' in next) {
        update({ running: undefined, failure: next.failure })
        return
      }
      const outcome: Outcome =
        type === 'replay' && last
          ? {
              ...last,
              ...result,
              report: {
                ...next.report,
                notSimulated: last.report.notSimulated,
                unavailable: last.report.unavailable,
              },
              before: last.report.damage,
            }
          : {
              ...result,
              report: next.report,
              options,
              stoppedEarly: (state.running?.progress?.done ?? total) < total,
            }
      update({ running: undefined, outcome })
    } catch (error) {
      if (run !== own) return
      console.error(error)
      run = undefined
      update({ running: undefined, failure: 'error' })
    }
  }
  return {
    subscribe(notify: () => void) {
      listeners.add(notify)
      return () => listeners.delete(notify)
    },
    snapshot: () => state,
    start,
    change: (draft: SearchOptions) => update({ draft }),
    hide: (hidden: readonly Layer[]) => update({ hidden }),
    cancel() {
      run?.cancel()
      run = undefined
      update({ running: undefined })
    },
    finish() {
      if (!state.running) return
      run?.finish()
      update({ running: { ...state.running, finishing: true } })
    },
  }
}

const sessions = new WeakMap<
  ZzzDatabase,
  Map<string, ReturnType<typeof simulationSession>>
>()

export function useSimulation(database: ZzzDatabase, key: string) {
  let saved = sessions.get(database)
  if (!saved) {
    saved = new Map()
    sessions.set(database, saved)
  }
  let session = saved.get(key)
  if (!session) {
    session = simulationSession()
    saved.set(key, session)
  }
  const state = useSyncExternalStore(session.subscribe, session.snapshot)
  return { ...state, ...session }
}
