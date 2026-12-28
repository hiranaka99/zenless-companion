import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  changeConditionals,
  type TeamConditional,
} from '@zenless-companion/zzz/db'
import type { AgentSetup, SquadMember } from '../agentCalculator'
import type { TrialChange } from './trialChanges'

/**
 * Gives a squad member another W-Engine. It starts with the conditionals that
 * the squad has saved.
 * @param updates Conditionals to change after that, in order
 */
export function wengineChange(
  { agent, squad }: AgentSetup,
  member: CharacterKey,
  wengine: NonNullable<SquadMember['wengine']>,
  updates: readonly TeamConditional[] = []
) {
  return {
    member,
    build: { wengine },
    conditionals: changeConditionals(
      agent.character.key,
      squad.settings.conditionals,
      updates
    ),
  } satisfies TrialChange
}

export type WengineChange = ReturnType<typeof wengineChange>
