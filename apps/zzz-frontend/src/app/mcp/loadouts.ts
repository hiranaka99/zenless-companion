import {
  allCharacterKeys,
  allDiscSetKeys,
  allDiscSlotKeys,
  type CharacterKey,
  type DiscSetKey,
} from '@zenless-companion/zzz/consts'
import {
  type Equipment,
  type GearSlot,
  isDisc,
  occupant,
  type ZzzDatabase,
} from '@zenless-companion/zzz/db'
import { readAgentSetup } from '@zenless-companion/zzz/formula-ui'
import { i18n } from '@zenless-companion/zzz/i18n'
import { z } from 'zod'
import { compare, score } from './calculate'
import { comparableGain, setsOf } from './gearMetrics'
import { gameVersion, plain } from './skills'
import { compareSquads, type SquadOptions } from './squads'

export const loadoutRequest = z.object({
  loadouts: z
    .array(
      z.strictObject({
        agent: z.enum(allCharacterKeys),
        pieces: z.array(z.string().min(1).max(100)).min(1).max(7),
      })
    )
    .min(1)
    .max(12),
})
export type Loadouts = z.infer<typeof loadoutRequest>['loadouts']

// Flavor text must never prevent otherwise valid calculations or previews.
export function setText(value: unknown) {
  if (typeof value === 'string') return plain(value)
  if (value && typeof value === 'object') {
    const rows = Object.entries(value)
    if (
      rows.length &&
      rows.every(([k, v]) => /^\d+$/.test(k) && typeof v === 'string')
    )
      return plain(value as Record<string, string>)
  }
  return null
}

export async function discSets(keys: readonly DiscSetKey[]) {
  const unique = [...new Set(keys)]
  await i18n
    .loadNamespaces(unique.map((k) => `disc_${k}_gen`))
    .catch(() => undefined)
  return Object.fromEntries(
    unique.map((key) => {
      const ns = `disc_${key}_gen`
      const text = i18n.getResourceBundle('en', ns) as
        | { name: unknown; desc2: unknown; desc4: unknown }
        | undefined
      return [
        key,
        {
          name: typeof text?.name === 'string' ? text.name : key,
          twoPiece: setText(text?.desc2),
          fourPiece: setText(text?.desc4),
          source: new URL(`./assets/locales/en/${ns}.json`, location.href).href,
        },
      ]
    })
  )
}

export async function describeSets(input: unknown) {
  const { sets } = z
    .object({ sets: z.array(z.enum(allDiscSetKeys)).min(1).max(32) })
    .parse(input)
  return {
    gameVersion,
    sets: await discSets(sets),
    guidance:
      'Cite source for set effects. Missing descriptions are unknown. Four pieces unlock the effect but triggers can still be inactive.',
  }
}

function gear(db: ZzzDatabase, agent: CharacterKey, slot: GearSlot) {
  const id = occupant(db.chars.get(agent), slot)
  return slot === 'wengine' ? db.wengines.get(id) : db.discs.get(id)
}

function summary(item: Equipment | undefined) {
  if (!item) return null
  return isDisc(item)
    ? {
        id: item.id,
        setKey: item.setKey,
        slot: item.slotKey,
        mainStat: item.mainStatKey,
        level: item.level,
        owner: item.location || null,
      }
    : {
        id: item.id,
        key: item.key,
        level: item.level,
        phase: item.phase,
        owner: item.location || null,
      }
}

// Assign each requested slot once on an isolated copy. The ordinary inventory
// swap moves its displaced item to the incoming item's then-current owner.
// This also resolves chains, cycles, and explicit spare replacements.
export function stageLoadouts(db: ZzzDatabase, loadouts: Loadouts) {
  const next = loadouts.length ? db.cloneForPreview() : db
  if (!next.isStaging)
    throw new Error('Expected an isolated equipment preview.')
  const touched = new Set<CharacterKey>()
  const used = new Set<string>()
  const requested = new Set<CharacterKey>()
  for (const { agent, pieces } of loadouts) {
    if (requested.has(agent)) throw new Error('List each Agent only once.')
    requested.add(agent)
    touched.add(agent)
    const plan = compare(db, agent, pieces)
    for (const item of plan.items) {
      if (used.has(item.id))
        throw new Error('A piece cannot be assigned twice.')
      used.add(item.id)
      if (item.location) touched.add(item.location)
      if (
        item.location &&
        item.location !== agent &&
        db.charMeta.get(item.location).keepGear
      )
        throw new Error(`${item.location} has protected equipment.`)
      const manager = isDisc(item) ? next.discs : next.wengines
      if (
        manager.get(item.id)?.location !== agent &&
        !manager.set(item.id, { location: agent })
      )
        throw new Error('Unable to stage this equipment change.')
    }
  }
  for (const { agent, pieces } of loadouts)
    for (const id of pieces) {
      if ((next.discs.get(id) ?? next.wengines.get(id))?.location !== agent)
        throw new Error('Conflicting piece assignments.')
    }
  return { next, touched, requested }
}

export async function compareLoadouts(
  db: ZzzDatabase,
  loadouts: Loadouts,
  signal?: AbortSignal,
  squads?: SquadOptions
) {
  const { next, touched, requested } = stageLoadouts(db, loadouts)
  // Also score saved targets whose teammates changed, even if the owner kept all their gear.
  for (const [key, team] of db.teams.entries) {
    if (
      db.chars.get(key) &&
      team.teammates.some((t) => touched.has(t.characterKey))
    )
      requested.add(key)
  }
  const impacts = []
  const setKeys = new Set<DiscSetKey>()
  for (const agent of new Set([...touched, ...requested])) {
    signal?.throwIfAborted()
    const before = readAgentSetup(db, agent)
    const after = readAgentSetup(next, agent)
    if (!before || !after)
      throw new Error('An affected Agent is missing from this roster.')
    const [oldScore, newScore] = await Promise.all([
      score(before),
      score(after),
    ])
    const changes = []
    for (const slot of [...allDiscSlotKeys, 'wengine'] as const) {
      const old = gear(db, agent, slot)
      const item = gear(next, agent, slot)
      if (old?.id === item?.id) continue
      const incoming =
        item &&
        (isDisc(item) ? db.discs.get(item.id) : db.wengines.get(item.id))
      const backups =
        old &&
        isDisc(old) &&
        !loadouts.some(
          (l) => l.agent === agent && item && l.pieces.includes(item.id)
        )
          ? next.discs.values
              .filter(
                (d) =>
                  !d.location && d.slotKey === slot && d.setKey === old.setKey
              )
              .sort(
                (a, b) =>
                  Number(b.mainStatKey === old.mainStatKey) -
                    Number(a.mainStatKey === old.mainStatKey) ||
                  b.level - a.level
              )
              .slice(0, 3)
              .map((d) => summary(db.discs.get(d.id)))
          : []
      changes.push({
        slot,
        before: old ?? null,
        after: incoming ?? null,
        spareAlternatives: backups.length ? backups : undefined,
      })
    }
    const beforeSets = setsOf(before.agent.discs)
    const afterSets = setsOf(after.agent.discs)
    for (const { key } of [...beforeSets, ...afterSets]) setKeys.add(key)
    impacts.push({
      agent,
      changes,
      beforeSets,
      afterSets,
      before: oldScore,
      after: newScore,
      percent: comparableGain(oldScore, newScore),
      squad: before.squad.members,
      critMode: before.squad.settings.critMode,
      activeConditions: before.squad.settings.conditionals.filter(
        (c) => c.condValue
      ),
      keepGear: db.charMeta.get(agent).keepGear ?? false,
    })
  }
  const plan = squads
    ? await compareSquads(db, next, squads, signal)
    : undefined
  for (const member of plan?.roster ?? [])
    for (const { key } of member.sets) setKeys.add(key)
  return {
    gameVersion,
    plan,
    hypothetical: true,
    impacts,
    sets: await discSets([...setKeys]),
    guidance:
      'All assignments evaluated together. Impacts use saved setups. Use plan.squads for hypothetical squad results. An empty after means a lost slot. Spare alternatives are suggestions only. Recompare the complete allocation before recommending one. A stat target alone cannot establish team impact.',
  }
}
export type Comparison = Awaited<ReturnType<typeof compareLoadouts>>

// Keep the complete report in the paired tab for preview. Send only the
// decision inputs during exploration, with target identities for every delta.
export function summarizeComparison(report: Comparison) {
  const { plan, impacts, sets: _, ...rest } = report
  if (!plan) return report
  type Squad = (typeof plan.squads)[number]
  type Row =
    | Squad
    | Squad['alternatives'][number]
    | Squad['teammateTargets'][number]
  // Only the label and kind describe both builds. A cap gap belongs to
  // one specific score and is available on each side in the full report.
  function supportLabel(score: (typeof impacts)[number]['before']) {
    const objective = score.supportObjective
    return objective && { kind: objective.kind, label: objective.label }
  }
  function result(row: Row) {
    const { target, trials, assumptions, members } = row
    return {
      target,
      members,
      assumptionChanges:
        'assumptionChanges' in row ? row.assumptionChanges : undefined,
      bangboo: assumptions.bangboo?.key ?? null,
      combat: assumptions.combat,
      savedConditions: assumptions.conditions.filter(
        (c) =>
          ![
            ...assumptions.combat.applied,
            ...(assumptions.combat.derived ?? []),
          ].some(
            (a) =>
              a.agent === c.src &&
              (a.equipment ?? a.agent) === c.sheet &&
              a.name === c.condKey
          ) &&
          !assumptions.overrides.some(
            (a) =>
              a.agent === c.src &&
              (a.equipment ?? a.agent) === c.sheet &&
              a.name === c.condKey
          )
      ),
      recommended: trials[0].before.recommended,
      supportObjective: supportLabel(trials[0].before),
      gazeAssumptions: trials[0].before.gazeAssumptions,
      hits: trials[0].before.names,
      unit: trials[0].before.unit,
      trials: trials.map((t) => ({
        state: t.state,
        before: t.before.availableHits.every(Boolean) ? t.before.value : null,
        after: t.after.availableHits.every(Boolean) ? t.after.value : null,
        percent: t.percent,
        switchEffects: t.after.switchEffects,
        versusPrimary: 'versusPrimary' in t ? t.versusPrimary : undefined,
      })),
    }
  }
  return {
    ...rest,
    detail: 'summary',
    impacts: impacts.map(
      ({ agent, changes, percent, beforeSets, afterSets, before }) => ({
        agent,
        changes,
        percent,
        beforeSets,
        afterSets,
        hits: before.hits,
        supportObjective: supportLabel(before),
        gazeAssumptions: before.gazeAssumptions,
      })
    ),
    plan: {
      ...plan,
      squads: plan.squads.map((row) => ({
        ...result(row),
        number: row.number,
        abilities: row.abilities,
        mechanics: row.mechanics,
        teammateTargets: row.teammateTargets.map(result),
        alternatives: row.alternatives.map((a) => ({
          ...result(a),
          number: a.number,
          conflicts: a.conflicts,
          review: a.review,
          mechanicChanges: a.mechanicChanges,
          inactive: a.abilities
            .filter((x) => x.eligible === false)
            .map((x) => x.agent),
          unknown: a.abilities
            .filter((x) => x.eligible === null)
            .map((x) => x.agent),
        })),
      })),
    },
  }
}
