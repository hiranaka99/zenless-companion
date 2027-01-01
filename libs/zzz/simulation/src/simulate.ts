import {
  type AttackingBangboo,
  attackingBangboos,
  loadAgentActions,
  type Rotation,
  type RotationResult,
  recordedEnemy,
  replaySquadRotation,
  type SearchProgress,
  searchSquadRotation,
  squadDazeLevels,
  squadEffectTimeline,
} from '@zenless-companion/zzz/formula'
import {
  agentCalculator,
  type CalculatorInputs,
  loadCalculatorSheets,
} from '@zenless-companion/zzz/formula-ui/calculator'
import { move, type SimulationReport, simulationReport } from './report.js'

/** Everything is plain data, so that it can go to a worker. */
export type SimulationRequest = {
  inputs: CalculatorInputs
  /** Attacks next to the squad, unless the squad has its own Bangboo */
  bangboo?: AttackingBangboo
} & (
  | {
      type: 'search'
      durationMs: number
      /** Rotations to try. More take longer and find better ones */
      tries: number
      /** Another number searches in another order */
      seed?: number
    }
  /** Play a rotation again, for example with other gear */
  | { type: 'replay'; rotation: Rotation }
)

export type SimulationAnswer =
  | { type: 'progress'; progress: SearchProgress }
  | { type: 'report'; report: SimulationReport }
  | { type: 'failed'; failure: SimulationFailure }

/**
 * - `noRecordings`: nobody in the squad has recorded actions
 * - `unplayable`: the squad can't afford a step of the rotation
 */
export type SimulationFailure = 'noRecordings' | 'unplayable'

/**
 * Yields its progress after every try, and the report or a failure at the end.
 * @param isStopped Return true to go on with the best rotation so far
 */
export async function* simulate(
  { inputs, bangboo: chosen, ...request }: SimulationRequest,
  isStopped: () => boolean = () => false
): AsyncGenerator<SimulationAnswer, void> {
  const members = [inputs.agent, ...inputs.teammates].map(
    ({ character }) => character
  )
  const [recorded] = await Promise.all([
    Promise.all(
      members.map(
        async ({ key, mindscape }) =>
          [key, await loadAgentActions(key, mindscape)] as const
      )
    ).then((entries) => new Map(entries)),
    loadCalculatorSheets(inputs),
  ])
  const calc = agentCalculator(inputs)
  const timelineOf = (rotation: Rotation, result: RotationResult) => ({
    effects: squadEffectTimeline(calc, rotation, result),
    daze: squadDazeLevels(calc, rotation, result),
  })
  const saved = inputs.squad.bangboo?.key
  const bangboo = saved
    ? attackingBangboos.find((key) => key === saved)
    : chosen

  if (request.type === 'replay') {
    const enemy = { ...(request.rotation.enemy ?? recordedEnemy), bangboo }
    const rotation = { ...request.rotation, enemy }
    const result = replaySquadRotation(calc, rotation)
    yield result.status === 'complete'
      ? {
          type: 'report',
          // What is missing depends on the Agents, not on their gear.
          report: simulationReport(
            rotation,
            result,
            recorded,
            timelineOf(rotation, result),
            { notSimulated: [], unavailable: [] }
          ),
        }
      : { type: 'failed', failure: 'unplayable' }
    return
  }

  if (![...recorded.values()].some((actions) => actions?.visits.length)) {
    yield { type: 'failed', failure: 'noRecordings' }
    return
  }
  const search = searchSquadRotation(calc, {
    squad: members.map(({ key, mindscape }) => ({
      key,
      mindscape,
      actions: recorded.get(key),
    })),
    durationMs: request.durationMs,
    tries: request.tries,
    seed: request.seed,
    enemy: { ...recordedEnemy, bangboo },
  })
  let step = search.next()
  while (!step.done) {
    yield { type: 'progress', progress: step.value }
    step = search.next(isStopped())
  }
  const { rotation, result, notSimulated, unavailable } = step.value
  yield {
    type: 'report',
    report: simulationReport(
      rotation,
      result,
      recorded,
      timelineOf(rotation, result),
      {
        notSimulated,
        unavailable: unavailable.map((id) => move(id, recorded)),
      }
    ),
  }
}
