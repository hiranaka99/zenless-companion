import {
  allDiscSlotKeys,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
import type { ZzzDatabase } from '@zenless-companion/zzz/db'
import { effectiveConditionals } from '@zenless-companion/zzz/formula'
import {
  type AgentSetup,
  calculateSetup,
} from '@zenless-companion/zzz/formula-ui'
import { i18n } from '@zenless-companion/zzz/i18n'
import {
  abilityGate,
  changesBetween,
  type Interaction,
  interactions,
  mechanicsVersion,
  type Progression,
} from '@zenless-companion/zzz/synergy'
import { z } from 'zod'
import { score } from './calculate'
import { comparableGain, setsOf } from './gearMetrics'
import { hitName, skillTextLink } from './skills'
import {
  cyclicTeammates,
  enemyState,
  enemyStates,
  prepareSquad,
  type SquadRequest,
  squadRequest,
  trialStates,
} from './squadSetup'

export const squadOptions = z.object({
  squads: z
    .array(
      squadRequest.extend({
        alternatives: z
          .array(squadRequest.omit({ target: true }))
          .max(4)
          .optional(),
      })
    )
    .min(1)
    .max(6),
  enemyState: enemyStates.default('both'),
})
export type SquadOptions = z.infer<typeof squadOptions>

export async function ability(
  agent: CharacterKey,
  members: readonly CharacterKey[],
  progression: Progression
) {
  const ns = `char_${agent}_gen`
  await i18n.loadNamespaces(ns).catch(() => undefined)
  return {
    ...abilityGate(agent, members, progression),
    name: i18n.getResourceBundle('en', ns)?.ability?.name as string | undefined,
    source: skillTextLink(agent),
  }
}

function equipment(db: ZzzDatabase, agent: CharacterKey) {
  const c = db.chars.get(agent)!
  const engine = db.wengines.get(c.equippedWengine)
  const discs = allDiscSlotKeys.flatMap((slot) => {
    const d = db.discs.get(c.equippedDiscs[slot])
    return d ? [{ id: d.id, slot, setKey: d.setKey }] : []
  })
  return {
    agent,
    level: c.level,
    mindscape: c.mindscape,
    potential: c.potential,
    core: c.core,
    wengine: engine
      ? {
          key: engine.key,
          id: engine.id,
          phase: engine.phase,
          level: engine.level,
        }
      : null,
    discs,
    sets: setsOf(discs),
    missing: allDiscSlotKeys.filter((s) => !discs.some((d) => d.slot === s)),
  }
}

// A requested switch can be locked, gated, irrelevant to this hit or
// superseded by a snapshot. Measure its marginal effect with the same gear,
// entry snapshot and enemy state. Zero says nothing about other targets.
function switchEffects(
  setup: AgentSetup,
  result: Awaited<ReturnType<typeof score>>,
  mechanics: Interaction[],
  timed: boolean
) {
  const { squad } = setup
  const { settings } = squad
  const effects = mechanics.flatMap(({ condition, owner, status }) => {
    if (!condition) return []
    const remaining = settings.conditionals.filter(
      (c) =>
        !(
          c.src === owner &&
          c.sheet === owner &&
          c.condKey === condition &&
          c.condValue
        )
    )
    const requested = remaining.length !== settings.conditionals.length
    const member = [setup.agent, ...setup.teammates].find(
      (m) => m.character.key === owner
    )!
    const unlocked = effectiveConditionals(owner, member.character).has(
      condition
    )
    const without = requested
      ? calculateSetup({
          ...setup,
          squad: {
            ...squad,
            settings: { ...settings, conditionals: remaining },
          },
        }).value
      : result.value
    return [
      {
        owner,
        condition,
        requested,
        unlocked,
        eligible: status === 'unknown' ? null : status === 'available',
        history:
          timed &&
          (condition === 'daydreamersCounterpoint' ||
            condition === 'focusedCreation')
            ? 'timeline'
            : 'unverified',
        delta:
          result.value == null ||
          without == null ||
          !result.availableHits.every(Boolean)
            ? null
            : result.value - without,
      },
    ]
  })
  return effects.length ? effects : undefined
}

export async function compareSquads(
  db: ZzzDatabase,
  next: ZzzDatabase,
  options: SquadOptions,
  signal?: AbortSignal
) {
  const roster = new Set<CharacterKey>()
  const primary = new Set<CharacterKey>()
  const conflicts = new Set<CharacterKey>()
  async function evaluate(spec: SquadRequest, anchor = spec.target) {
    signal?.throwIfAborted()
    const before = await prepareSquad(db, spec, signal, anchor)
    const changed =
      db !== next &&
      before.squad.members.some((k) => {
        const current = db.chars.get(k)!
        const proposed = next.chars.get(k)!
        return (
          current.equippedWengine !== proposed.equippedWengine ||
          allDiscSlotKeys.some(
            (slot) =>
              current.equippedDiscs[slot] !== proposed.equippedDiscs[slot]
          )
        )
      })
    const after = changed
      ? await prepareSquad(next, spec, signal, anchor)
      : before
    const { squad } = before
    const { members, settings } = squad
    for (const k of members) roster.add(k)
    const progression = Object.fromEntries(
      members.map((k) => [k, db.chars.get(k)!])
    )
    const abilities = await Promise.all(
      members.map((k) => ability(k, members, progression))
    )
    const mechanics = interactions(members, progression)
    const trials = []
    for (const state of trialStates(options.enemyState)) {
      signal?.throwIfAborted()
      const currentSetup =
        state === undefined ? before : enemyState(before, state)
      const proposedSetup =
        after === before
          ? currentSetup
          : state === undefined
            ? after
            : enemyState(after, state)
      const current = await score(currentSetup, before.combat.gazeShortfall)
      const proposed =
        after === before
          ? current
          : await score(proposedSetup, after.combat.gazeShortfall)
      const currentEffects = switchEffects(
        currentSetup,
        current,
        mechanics,
        !!spec.timeline
      )
      const proposedEffects =
        after === before
          ? currentEffects
          : switchEffects(proposedSetup, proposed, mechanics, !!spec.timeline)
      trials.push({
        state: current.hits.some(
          (h) => h.stunned !== undefined && h.stunned !== current.enemyStunned
        )
          ? 'mixed'
          : current.enemyStunned
            ? 'stunned'
            : 'unstunned',
        before: {
          ...current,
          switchEffects: currentEffects,
          names: current.hits.map((h) => hitName(h.ref)),
        },
        after: {
          ...proposed,
          switchEffects: proposedEffects,
          names: proposed.hits.map((h) => hitName(h.ref)),
        },
        percent: comparableGain(current, proposed),
      })
    }
    return {
      target: spec.target,
      members,
      abilities,
      mechanics: mechanics.map((m) => ({
        ...m,
        conditionEnabled: m.condition
          ? settings.conditionals.some(
              (c) =>
                c.src === m.owner &&
                c.sheet === m.owner &&
                c.condKey === m.condition &&
                c.condValue
            )
          : undefined,
      })),
      trials,
      assumptions: {
        critMode: settings.critMode,
        enemyDef: squad.enemyDef,
        enemyStunMultiplier: squad.enemyStunMultiplier,
        enemyStats: settings.enemyStats,
        bonusStats: settings.bonusStats,
        bangboo: squad.bangboo,
        combat: {
          ...before.combat,
          proposedDerived: after !== before ? after.combat.derived : undefined,
        },
        overrides: before.combat.overrides,
        conditions: settings.conditionals.filter(
          (c) =>
            c.condValue && !(c.sheet === 'enemy' && c.condKey === 'isStunned')
        ),
      },
    }
  }
  type Evaluation = Awaited<ReturnType<typeof evaluate>>
  function differences(primary: Evaluation, other: Evaluation) {
    const inputs = ({ assumptions: a, trials }: Evaluation) => ({
      critMode: a.critMode,
      enemyDef: a.enemyDef,
      enemyStunMultiplier: a.enemyStunMultiplier,
      enemyStats: a.enemyStats,
      bonusStats: a.bonusStats,
      bangboo: a.bangboo,
      preset: a.combat.preset,
      timeline: a.combat.timeline,
      conditions: a.conditions.map((c) => JSON.stringify(c)).sort(),
      enemyState: trials.map((t) => t.state),
    })
    const a = inputs(primary)
    const b = inputs(other)
    return (Object.keys(a) as (keyof typeof a)[]).filter(
      (key) => JSON.stringify(a[key]) !== JSON.stringify(b[key])
    )
  }
  const squads = []
  for (const spec of options.squads) {
    const row = await evaluate(spec)
    for (const member of row.members) {
      if (primary.has(member)) conflicts.add(member)
      primary.add(member)
    }
    const alternatives = []
    for (const choice of spec.alternatives ?? []) {
      const lineup =
        choice.teammates || choice.squadId
          ? choice
          : { teammates: spec.teammates, squadId: spec.squadId }
      const candidate = await evaluate({
        ...lineup,
        preset: choice.preset ?? spec.preset,
        conditions: choice.conditions,
        timeline: choice.timeline,
        target: spec.target,
      })
      alternatives.push({
        ...candidate,
        assumptionChanges: differences(row, candidate),
        trials: candidate.trials.map((trial, i) => ({
          ...trial,
          versusPrimary: comparableGain(row.trials[i].after, trial.after),
        })),
      })
    }
    // A teammate's saved target may be a stat or Daze. Keep the target,
    // settings and deltas separate rather than combining incompatible units.
    const teammateTargets = []
    for (const target of row.members.slice(1)) {
      const other = await evaluate(
        {
          target,
          ...(spec.squadId
            ? { squadId: spec.squadId }
            : { teammates: cyclicTeammates(row.members, target) }),
          preset: spec.preset,
          conditions: spec.conditions,
          timeline: spec.timeline,
        },
        spec.target
      )
      teammateTargets.push({
        target,
        members: other.members,
        assumptionChanges: differences(row, other),
        assumptions: other.assumptions,
        trials: other.trials,
      })
    }
    squads.push({ ...row, teammateTargets, alternatives })
  }
  const gear = [...roster].map((k) => equipment(next, k))
  const selected = gear.filter((m) => primary.has(m.agent))
  const discs = selected.flatMap((m) => m.discs.map((d) => d.id))
  const engines = selected.flatMap((m) => (m.wengine ? [m.wengine.id] : []))
  const independent =
    !conflicts.size &&
    new Set(discs).size === discs.length &&
    new Set(engines).size === engines.length
  const lineups = squads.map((row, index, all) => ({
    number: index + 1,
    ...row,
    alternatives: row.alternatives.map((alt, j) => {
      const conflicts = alt.members.filter((key) =>
        all.some((other, i) => i !== index && other.members.includes(key))
      )
      const removed = row.members.filter((key) => !alt.members.includes(key))
      const review = reviewAlternative(alt.trials.map((t) => t.versusPrimary))
      const mechanicChanges = changesBetween(row.mechanics, alt.mechanics)
      return {
        number: j + 1,
        ...alt,
        conflicts,
        removed,
        review,
        mechanicChanges,
      }
    }),
  }))
  const highlights = lineups.flatMap((row) =>
    row.alternatives
      .filter((a) => a.review !== 'lower' || a.mechanicChanges.length > 0)
      .map((a) => ({
        squad: row.number,
        target: row.target,
        alternative: a.number,
        members: a.members,
        removed: a.removed,
        outcome: a.review,
        assumptionChanges: a.assumptionChanges,
        mechanicChanges: a.mechanicChanges,
        disabledConditions: a.mechanics
          .filter(
            (m) => m.status === 'available' && m.conditionEnabled === false
          )
          .map((m) => m.condition),
        changes: a.trials.map((t) => ({
          state: t.state,
          percent: t.versusPrimary,
        })),
        conflicts: a.conflicts,
        inactive: a.abilities
          .filter((x) => x.eligible === false)
          .map((x) => x.agent),
        unknown: a.abilities
          .filter((x) => x.eligible === null)
          .map((x) => x.agent),
      }))
  )
  return {
    mechanicsVersion,
    highlights,
    independent,
    conflicts: [...conflicts],
    complete: selected.every((m) => m.wengine && !m.missing.length),
    counts: {
      agents: selected.length,
      discs: new Set(discs).size,
      wengines: new Set(engines).size,
    },
    // Keep decision-critical evidence ahead of verbose hit/condition details
    // for clients that truncate long tool responses.
    memberResults: lineups.map((row) => ({
      number: row.number,
      mechanics: row.mechanics.map(
        ({ source: _, evidence: __, ...mechanic }) => mechanic
      ),
      targets: [row, ...row.teammateTargets].map(({ target, trials }) => ({
        target,
        hits: trials[0].before.names,
        dimensions: trials[0].before.hits.map((h) => h.ref.dim),
        gains: trials.map(({ state, percent }) => ({ state, percent })),
      })),
      inactive: row.abilities
        .filter((a) => a.eligible === false)
        .map((a) => a.agent),
      unknown: row.abilities
        .filter((a) => a.eligible === null)
        .map((a) => a.agent),
    })),
    guidance:
      'Support objectives measure capacity on activation or progress to a cap, even with switches off. Compare actual teammate hits separately. Active assumes a hypothetical combat window. An explicit timeline replaces the related switches and expires them at the requested time. Equipment switches otherwise remain saved unless overridden. Each switchEffects delta measures only that switch on this target with entry held fixed. Check recipients, warnings and assumptionChanges. Listed switches do not establish activation, timing or uptime. Check assumptions.combat for applied, skipped and overridden switches. Off clears Agent switches only. Compare mechanicChanges first. A lost resource trigger can outweigh a higher hit. Check disabled conditions before drawing conclusions. Mechanic coverage is partial, outside effects have no frequency model. Explain every highlighted alternative, conflicts, inactive or unknown abilities, and lost teammate contributions. Only primary lineups count toward independence. Teammate targets use each member’s own settings with the same lineup and explicit overrides. Never add their scores. Check missing gear and conflicts before recommending. Each trial compares current and proposed gear in the same lineup. Alternatives use the same proposed allocation and compare against that primary target. Their conflicts list members already needed in other primary squads. Review changed buffs and equal results. Eligibility checks lineup requirements only. Unknown requirements or unavailable gains are null. These are selected targets under assumed conditions, not rotation DPS or a ranking of all squads. Never sum targets or claim strongest teams.',
    squads: lineups,
    roster: gear,
  }
}

export function reviewAlternative(deltas: (number | null)[]) {
  const wins = deltas.some((n) => n !== null && n > 0)
  const losses = deltas.some((n) => n !== null && n < 0)
  if (wins && losses) return 'split'
  if (deltas.includes(null)) return 'incomplete'
  if (wins) return 'higher'
  if (deltas.includes(0)) return 'tie'
  return 'lower'
}
