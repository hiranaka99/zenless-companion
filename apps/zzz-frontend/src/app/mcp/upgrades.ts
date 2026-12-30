import {
  allCharacterKeys,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
import type { ZzzDatabase } from '@zenless-companion/zzz/db'
import {
  type AgentSetup,
  calculateSetup,
  targetUnit,
} from '@zenless-companion/zzz/formula-ui'
import {
  agentChanges,
  targetsAfter,
} from '@zenless-companion/zzz/formula-ui/upgrades'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import { z } from 'zod'
import {
  citationGuidance,
  gameVersion,
  gazeAssumptions,
  optimizeLink,
  skillTextLink,
  supportObjectiveInfo,
} from './skills'
import {
  enemyState,
  enemyStates,
  prepareSquad,
  type SquadRequest,
  squadRequest,
  trialStates,
} from './squadSetup'

const key = z.enum(allCharacterKeys)
const request = z.object({
  squads: z.array(squadRequest).min(1).max(32).optional(),
  playerTeams: z.array(z.array(key).min(2).max(3)).max(12).default([]),
  enemyState: enemyStates.default('saved'),
})
function trials(setup: AgentSetup) {
  const { target, value } = calculateSetup(setup)
  const candidates = [setup.agent, ...setup.teammates].flatMap(
    (member) => agentChanges(member).skills
  )
  const results = targetsAfter(
    setup,
    candidates.map((t) => t.change)
  )
  const changes = candidates.flatMap(({ skill, level, change }) => {
    const after = results.next().value
    if (after === value) return []
    return [
      {
        agent: change.member,
        skill,
        level,
        after: after ?? null,
        percent:
          value && after !== undefined ? ((after - value) / value) * 100 : null,
      },
    ]
  })
  return {
    stunned: target.enemyStunned,
    hits: target.list,
    gazeAssumptions: gazeAssumptions(target.list),
    supportObjective:
      !target.several && target.ref
        ? supportObjectiveInfo(target.ref)
        : undefined,
    recommended: target.recommended,
    unavailableHits: target.hits.flatMap((hit, i) =>
      hit.available ? [] : [i + 1]
    ),
    unit: targetUnit(target),
    current: value ?? null,
    tested: candidates.length,
    changes,
  }
}

export async function analyzeUpgrades(
  db: ZzzDatabase,
  input: unknown,
  signal?: AbortSignal
) {
  const options = request.parse(input)
  // The caller can relay a player's explicit statement for this call only.
  // Never infer usage from gear, saved teams or hypothetical trial inputs.
  for (const team of options.playerTeams) {
    if (
      new Set(team).size !== team.length ||
      team.some((k) => !db.chars.get(k))
    )
      throw new Error('Player teams must list distinct owned Agents.')
  }
  const requests: SquadRequest[] =
    options.squads ?? db.chars.keys.map((target) => ({ target }))
  const agents = new Map<
    CharacterKey,
    {
      level: number
      discs: number
      wengine: boolean
      next: Record<string, number>
    }
  >()
  const analyses = []
  const skipped: { target: CharacterKey; missing: CharacterKey[] }[] = []
  for (const spec of requests) {
    // Let navigation and cancellation run between targets.
    await new Promise((resolve) => setTimeout(resolve, 0))
    signal?.throwIfAborted()
    if (!options.squads) {
      // Old imports can contain team members outside the owned roster.
      const missing = db.teams
        .get(spec.target)
        ?.teammates.map((row) => row.characterKey)
        .filter((key) => !db.chars.get(key))
      if (missing?.length) {
        skipped.push({ target: spec.target, missing })
        continue
      }
    }
    const setup = await prepareSquad(db, { preset: 'saved', ...spec }, signal)
    if (setup.combat.gazeShortfall) throw new Error(setup.combat.gazeShortfall)
    const { squad } = setup
    for (const member of [setup.agent, ...setup.teammates]) {
      const { key, level } = member.character
      if (!agents.has(key))
        agents.set(key, {
          level,
          discs: member.discs.length,
          wengine: !!member.wengine,
          next: Object.fromEntries(
            agentChanges(member).skills.map((t) => [t.skill, t.level])
          ),
        })
    }
    const states = trialStates(options.enemyState)
    const confirmed = options.playerTeams.some(
      (team) =>
        team.length === squad.members.length &&
        team.every((k) => squad.members.includes(k))
    )
    const teamEvidence =
      squad.members.length === 1
        ? 'solo'
        : confirmed
          ? 'player-confirmed'
          : spec.teammates
            ? 'hypothetical'
            : 'saved-unconfirmed'
    analyses.push({
      teamEvidence,
      target: spec.target,
      members: squad.members,
      squadId: spec.squadId,
      hypothetical:
        (spec.teammates !== undefined && !confirmed) ||
        setup.combat.preset !== 'saved' ||
        !!spec.conditions?.length ||
        !!spec.timeline ||
        options.enemyState !== 'saved',
      combat: setup.combat,
      conditionOverrides: spec.conditions,
      source: spec.squadId
        ? 'named'
        : spec.teammates
          ? 'custom'
          : db.teams.get(spec.target)
            ? 'optimize'
            : 'default',
      bangboo: squad.bangboo,
      critMode: squad.settings.critMode,
      enemyDef: squad.enemyDef,
      enemyStunMultiplier: squad.enemyStunMultiplier,
      enemyStats: squad.settings.enemyStats,
      bonusStats: squad.settings.bonusStats,
      conditions: squad.settings.conditionals.filter(
        (row) =>
          row.condValue &&
          !(row.sheet === 'enemy' && row.condKey === 'isStunned')
      ),
      trials: states.map((state) =>
        trials(state === undefined ? setup : enemyState(setup, state))
      ),
    })
  }
  const soloTargets = analyses
    .filter((a) => a.members.length === 1)
    .map((a) => a.target)
  const namedSquadsAvailable = db.namedSquads.keys.length
  // Group only measurable gains. The detailed trials retain the target,
  // conditions and enemy state for each comparison. Never add unlike gains.
  const personal = new Set<CharacterKey>()
  type TeamGain = {
    analysisIndex?: number
    target: CharacterKey
    members: readonly CharacterKey[]
    personalGain: boolean
    supports: CharacterKey[]
  }
  const supportObjectives = []
  const confirmedTeams: TeamGain[] = []
  const conditionalTeams: TeamGain[] = []
  for (const [index, analysis] of analyses.entries()) {
    const gains = analysis.trials.flatMap((trial) =>
      trial.unavailableHits.length
        ? []
        : trial.changes.filter((c) => c.percent !== null && c.percent > 0)
    )
    if (!gains.length) continue
    const objective = analysis.trials[0].supportObjective
    if (objective) {
      supportObjectives.push({
        target: analysis.target,
        ...objective,
        members: analysis.members,
        improvedBy: [...new Set(gains.map((c) => c.agent))],
      })
      continue
    }
    if (analysis.teamEvidence === 'solo') {
      personal.add(analysis.target)
      continue
    }
    const group =
      analysis.teamEvidence === 'player-confirmed'
        ? confirmedTeams
        : conditionalTeams
    group.push({
      ...(options.squads ? { analysisIndex: index } : {}),
      target: analysis.target,
      members: analysis.members,
      personalGain: gains.some((c) => c.agent === analysis.target),
      supports: [
        ...new Set(
          gains.map((c) => c.agent).filter((k) => k !== analysis.target)
        ),
      ],
    })
  }
  const confirmed = analyses.some((a) => a.teamEvidence === 'player-confirmed')
  return {
    gameVersion,
    citations: citationGuidance,
    usage: {
      usualSquad: confirmed ? 'player-confirmed' : 'unknown',
      guidance:
        'Saved configurations do not establish play frequency. Use only exact player-confirmed teams as known lineups. Buff uptime and enemy state remain assumptions.',
    },
    advice: {
      personal: [...personal],
      supportObjectives,
      confirmedTeams,
      conditionalTeams,
      guidance:
        'These are unranked candidates with positive measured changes. Report supportObjectives separately. These measure capacity on activation or progress to a cap. Verify actual impact on a teammate’s own hits. Keep personal gains, confirmed teams and hypothetical pairings separate. State the target, trigger and stun state. Never combine these into a universal spending order.',
      conclusion: confirmed
        ? 'Prioritize the specified lineup only for the stated rotation. Explain when the choice changes.'
        : 'Give separate conditional picks. End with what would change the pick or ask which teams the player uses before giving one spending order.',
    },
    enemyState: options.enemyState,
    skipped,
    // Focused calls carry the full assumptions. Keep the roster pass small
    // enough to fit a tool response even when every Agent can level up.
    ...(options.squads
      ? {
          agents: Object.fromEntries(
            [...agents].map(([key, data]) => [
              key,
              {
                ...data,
                optimize: optimizeLink(key),
                skillText: skillTextLink(key),
              },
            ])
          ),
          analyses,
        }
      : {
          roster: analyses.map(
            ({ target, members, trials, conditions, teamEvidence }) => {
              const agent = agents.get(target)!
              const hits = trials[0].hits
              return {
                target,
                skillText: skillTextLink(target),
                teamEvidence: members.length > 1 ? teamEvidence : undefined,
                level: agent.level,
                specialty: getCharacterMeta(target).specialty,
                nextCore: agent.next.core,
                discs: agent.discs,
                wengine: agent.wengine,
                teammates: members.length > 1 ? members.slice(1) : undefined,
                activeConditions: conditions.length || undefined,
                supportObjective: trials[0].supportObjective,
                gazeAssumptions: trials[0].gazeAssumptions,
                metric: hits.length === 1 ? hits[0].ref.dim : 'multiple hits',
                hit: hits.length === 1 ? hits[0].ref.name : undefined,
                trials: trials.map((row) => ({
                  stunned: row.hits.some(
                    (hit) =>
                      hit.stunned !== undefined && hit.stunned !== row.stunned
                  )
                    ? 'mixed'
                    : row.stunned,
                  tested: row.tested,
                  unavailable: row.unavailableHits.length || undefined,
                  changes: row.changes.map(
                    ({ agent, skill, level, percent }) => ({
                      member: agent === target ? undefined : agent,
                      skill,
                      level,
                      percent:
                        percent === null
                          ? null
                          : Number(percent.toPrecision(6)),
                    })
                  ),
                })),
              }
            }
          ),
        }),
    soloTargets,
    namedSquadsAvailable,
    interpretation:
      'Each available next skill and Core level is tested independently for every listed member. Only changes are shown. An omitted member means the target owner. Null percent means no valid relative comparison. Stat targets and solo setups can miss squad buffs. Zero change applies only to the selected target and conditions. Costs and total team DPS are not measured. Compare like targets only. Use get_agent_skills with an array of shortlisted Agent keys for compact conditions and links. Test supports in a focused call with the same teammate and buffs off and on.',
  }
}
