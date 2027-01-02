import { countedResources, enemyEvents } from './enemy'
import {
  conditionId,
  type OwnedCondition,
  type squadReplayer,
} from './formulas'
import { kitFollowUps } from './kitRules'
import {
  type CompiledRotation,
  compileRotation,
  type Rotation,
  type ScheduledEvent,
} from './rotation'
import { type OwnedRule, timeEffects } from './timeEffects'

type Replayer = ReturnType<typeof squadReplayer>

export type RotationResult = ReturnType<Replayer['replay']> &
  Omit<CompiledRotation, 'trial'> & {
    /** The played step that the replay stopped at */
    failedStep?: CompiledRotation['steps'][number]
    /**
     * Conditions that nothing timed, if the rotation asked for it. They stayed
     * as they were saved for the whole rotation. `held` lists the active ones.
     */
    untimed?: Pick<OwnedCondition, 'actor' | 'sheet' | 'condition'>[]
    /** Stuns, Anomalies and Disorders that the hits caused */
    caused?: readonly ScheduledEvent[]
    /** Whether `caused` fits the hits exactly. Without it, it is close */
    settled?: boolean
  }

/** Enough for fights of several minutes. Most need three or four */
const maxPasses = 20

/**
 * With an `enemy`, the hits decide when it is Stunned, and that changes the hits.
 * So play the rotation again with the Stuns and Anomalies of the last pass until
 * they stay the same.
 */
export function replayRotation(
  replayer: Replayer,
  rotation: Rotation,
  guess: readonly ScheduledEvent[] = []
): RotationResult {
  const { enemy, events = [] } = rotation
  if (!enemy) return playRotation(replayer, rotation)
  let caused = guess
  const counted = countedResources(rotation.resources)
  for (let pass = 1; ; pass++) {
    const result = playRotation(replayer, {
      ...rotation,
      events: [...events, ...caused],
    })
    const next = enemyEvents(
      result.ledger,
      enemy,
      counted,
      replayer.anomalies()
    )
    const settled = JSON.stringify(next) === JSON.stringify(caused)
    if (settled || pass === maxPasses) return { ...result, caused, settled }
    caused = next
  }
}

function playRotation(
  { conditions, replay }: Replayer,
  rotation: Rotation
): RotationResult {
  const { trial: played, ...rest } = compileRotation(rotation)
  let compiled = rest
  let trial = played
  let timed: OwnedRule[] = []
  let untimed: RotationResult['untimed']
  if (rotation.timeEffects) {
    const byHand = new Set(
      trial.events.flatMap((e) =>
        e.type === 'effect'
          ? [conditionId(e)]
          : e.type === 'hit'
            ? (e.settings ?? []).map(conditionId)
            : []
      )
    )
    const open = conditions().filter((c) => !byHand.has(conditionId(c)))
    timed = open.flatMap((c) => (c.rule ? [{ ...c, rule: c.rule }] : []))
    untimed = open.flatMap(({ actor, sheet, condition, rule }) =>
      rule ? [] : [{ actor, sheet, condition }]
    )
    const { origins, ...withEffects } = timeEffects(
      trial,
      compiled.origins,
      timed,
      kitFollowUps,
      rotation.enemy?.bangboo
    )
    trial = withEffects.trial
    compiled = { ...compiled, origins }
  }
  const result = replay(trial, timed)
  const origin = result.failure && compiled.origins[result.failure.index]
  return {
    ...result,
    ...compiled,
    ...(untimed && { untimed }),
    ...(origin !== undefined && { failedStep: compiled.steps[origin] }),
  }
}
