import {
  allCharacterKeys,
  allDiscSetKeys,
  allWengineKeys,
  bangbooMaxLevels,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
import {
  getTeamTarget,
  targetAgentIssue,
  withEnemyStunned,
  type ZzzDatabase,
} from '@zenless-companion/zzz/db'
import {
  type AgentSetup,
  loadCalculatorSheets,
  readAgentSetup,
} from '@zenless-companion/zzz/formula-ui'
import { veilEventTypes } from '@zenless-companion/zzz/synergy'
import { z } from 'zod'
import { applyCombatPreset } from './combatPresets'

const key = z.enum(allCharacterKeys)
export const enemyStates = z.enum(['saved', 'stunned', 'unstunned', 'both'])
export const squadRequest = z.strictObject({
  target: key,
  preset: z.enum(['active', 'saved', 'off']).optional(),
  teammates: z.array(key).max(2).optional(),
  squadId: z.string().min(1).max(100).optional(),
  timeline: z
    .strictObject({
      at: z.number().nonnegative(),
      events: z
        .array(
          z.strictObject({
            type: z.enum(veilEventTypes),
            actor: key,
            at: z.number().nonnegative(),
            stunMultiplier: z.number().min(100).optional(),
          })
        )
        .max(64),
    })
    .optional(),
  conditions: z
    .array(
      z.strictObject({
        agent: key,
        equipment: z.enum([...allDiscSetKeys, ...allWengineKeys]).optional(),
        recipient: key.optional(),
        name: z.string().min(1).max(100),
        value: z.number(),
      })
    )
    .max(16)
    .optional(),
})
export type SquadRequest = z.infer<typeof squadRequest>

function requireSetup(db: ZzzDatabase, agent: CharacterKey) {
  const setup = readAgentSetup(db, agent)
  if (!setup)
    throw new Error(
      `${agent} is missing from this roster. Choose an owned Agent.`
    )
  return setup
}

// Optimize follows one explicit choice. Do not follow a second target
// selected on the teammate's own page, or silently change the objective.
export function savedSearchTarget(db: ZzzDatabase, wearer: CharacterKey) {
  const team = db.teams.get(wearer)
  const target = team && getTeamTarget(team).agent
  if (!target) return wearer
  const issue = targetAgentIssue(db, wearer, target)
  if (issue)
    throw new Error(
      `Saved Optimize target ${target} for ${wearer} is unavailable (${issue}). Check both squads in Optimize or specify a trial squad.`
    )
  return target
}

// Calculations put the target first. Rotate so every member still has the
// same next Agent, including when a teammate's own hits are being scored.
export function cyclicTeammates(
  members: readonly CharacterKey[],
  target: CharacterKey
) {
  const i = members.indexOf(target)
  if (i < 0)
    throw new Error('Choose a saved squad containing the target Agent.')
  return [...members.slice(i + 1), ...members.slice(0, i)]
}

// Start with the target owner's Optimize settings. A named squad contains
// membership and a Bangboo, but no target or assumptions about buff uptime.
function compose(
  db: ZzzDatabase,
  { target, teammates, squadId }: SquadRequest
): AgentSetup {
  const base = requireSetup(db, target)
  if (squadId && teammates)
    throw new Error('Specify a squad ID or teammates exclusively.')
  const named = squadId ? db.namedSquads.get(squadId) : undefined
  if (squadId && !named)
    throw new Error('Choose a saved squad containing the target Agent.')
  const others = named
    ? cyclicTeammates(named.agents, target)
    : (teammates ?? base.squad.members.slice(1))
  const members = [target, ...others]
  if (new Set(members).size !== members.length)
    throw new Error('Squad members must be unique.')
  const { squad } = base
  const includes = (src: CharacterKey) => members.includes(src)
  const settings = {
    ...squad.settings,
    conditionals: squad.settings.conditionals.filter(
      (c) => includes(c.src) && (!c.dst || includes(c.dst))
    ),
  }
  const bangboo =
    named && !named.bangboo
      ? undefined
      : named?.bangboo && named.bangboo !== squad.bangboo?.key
        ? { key: named.bangboo, ...bangbooMaxLevels, conditionals: [] }
        : squad.bangboo && {
            ...squad.bangboo,
            conditionals: squad.bangboo.conditionals.filter((c) =>
              includes(c.src)
            ),
          }
  return {
    ...base,
    teammates: others.map((k) => requireSetup(db, k).agent),
    squad: { ...squad, members, settings, bangboo },
  }
}

export function enemyState(setup: AgentSetup, stunned: boolean): AgentSetup {
  const { squad, savedHits } = setup
  // An explicit stun trial applies to every hit, including mixed targets.
  return {
    ...setup,
    savedHits: savedHits.map(({ stunned: _, ...hit }) => hit),
    squad: {
      ...squad,
      bothStates: undefined,
      settings: {
        ...squad.settings,
        conditionals: withEnemyStunned(
          squad.settings.conditionals,
          stunned,
          setup.agent.character.key
        ),
      },
    },
  }
}

export async function prepareSquad(
  db: ZzzDatabase,
  spec: SquadRequest,
  signal?: AbortSignal,
  anchor = spec.target,
  searchWearer?: CharacterKey
) {
  const base = compose(db, spec)
  await loadCalculatorSheets(base)
  signal?.throwIfAborted()
  return applyCombatPreset(base, spec, anchor, searchWearer)
}

export function trialStates(state: z.infer<typeof enemyStates>) {
  return state === 'both'
    ? [false, true]
    : state === 'saved'
      ? [undefined]
      : [state === 'stunned']
}
