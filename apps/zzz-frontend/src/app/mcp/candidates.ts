import {
  allCharacterKeys,
  allDiscSlotKeys,
} from '@zenless-companion/zzz/consts'
import { teamCharacterKeys, type ZzzDatabase } from '@zenless-companion/zzz/db'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import {
  abilityGate,
  enablingEvents,
  mechanicsVersion,
  requirementMet,
} from '@zenless-companion/zzz/synergy'
import { z } from 'zod'
import { setsOf } from './gearMetrics'
import { gameVersion, skillTextLink } from './skills'

const key = z.enum(allCharacterKeys)
const request = z.object({
  target: key.optional(),
  include: z.array(key).max(2).default([]),
  exclude: z.array(key).max(allCharacterKeys.length).default([]),
  offset: z.int().nonnegative().default(0),
  limit: z.int().min(1).max(30).default(3),
})

// Enumerate membership only. Use one stable order regardless of import order.
// Keep other specialty pairings visible even on a heavily invested roster.
export async function listCandidates(
  db: ZzzDatabase,
  input: unknown,
  signal?: AbortSignal
) {
  const { target, include, exclude, offset, limit } = request.parse(input)
  const roster = allCharacterKeys.filter(
    (k) => db.chars.get(k) && !exclude.includes(k)
  )
  if (
    [...include, ...(target ? [target] : [])].some((k) => !roster.includes(k))
  )
    throw new Error('Choose owned Agents outside the excluded list.')
  if (!target && (offset || limit > 5))
    throw new Error('Specify a target to page through its teammate pairs.')
  const saved = new Set(
    [
      ...db.namedSquads.values.map((s) => s.agents),
      ...db.teams.values.map(teamCharacterKeys),
    ]
      .filter((s) => s.length === 3)
      .map((s) => [...s].sort().join('/'))
  )
  const agents = roster.map((agent) => {
    const c = db.chars.get(agent)!
    const { specialty, attribute } = getCharacterMeta(agent)
    const { requirement } = abilityGate(agent, [agent], { [agent]: c })
    const engine = db.wengines.get(c.equippedWengine)
    const discs = allDiscSlotKeys.flatMap(
      (slot) => db.discs.get(c.equippedDiscs[slot]) ?? []
    )
    return {
      agent,
      specialty,
      attribute,
      level: c.level,
      core: c.core,
      mindscape: c.mindscape,
      potential: c.potential,
      equipped: !!engine && discs.length === allDiscSlotKeys.length,
      wengine: engine
        ? { key: engine.key, level: engine.level, phase: engine.phase }
        : null,
      sets: setsOf(discs),
      keepGear: db.charMeta.get(agent).keepGear ?? false,
      requirement,
      source: skillTextLink(agent),
    }
  })
  const targets = agents
    .filter((a) => !target || a.agent === target)
    .map((anchor) => {
      signal?.throwIfAborted()
      const others = agents.filter((a) => a !== anchor)
      const rows = []
      for (const [i, a] of others.entries())
        for (const b of others.slice(i + 1)) {
          const members = [anchor.agent, a.agent, b.agent]
          if (!include.every((k) => members.includes(k))) continue
          const group = [anchor, a, b]
          const eligible = group.map((m) =>
            requirementMet(m.agent, members, m.requirement)
          )
          const teammates = [a.agent, b.agent]
          rows.push({
            teammates,
            enables: enablingEvents(anchor.agent, members, eligible[0]),
            saved: saved.has([...members].sort().join('/')),
            equipped: group.every((m) => m.equipped),
            inactive: members.filter((_, i) => eligible[i] === false),
            unknown: members.filter((_, i) => eligible[i] === null),
            pair: [a.specialty, b.specialty].sort().join('/'),
            same: group.every((m) => m.specialty === anchor.specialty),
            level: a.level + b.level,
            core: a.core + b.core,
          })
        }
      rows.sort(
        (a, b) =>
          Number(b.equipped) - Number(a.equipped) ||
          a.inactive.length - b.inactive.length ||
          a.unknown.length - b.unknown.length ||
          b.level - a.level ||
          b.core - a.core
      )
      const seen = new Set<string>()
      const diverse = rows.filter((r) => {
        if (seen.has(r.pair)) return false
        seen.add(r.pair)
        return true
      })
      const same = rows.find((r) => r.same && r.equipped && !r.inactive.length)
      const enabling = rows.find(
        (r) => r.enables.length && r.equipped && !r.inactive.length
      )
      const ordered = [
        ...new Set([
          ...rows.filter((r) => r.saved),
          ...(enabling ? [enabling] : []),
          ...(same ? [same] : []),
          ...diverse,
          ...rows,
        ]),
      ]
      const candidates = ordered
        .slice(offset, offset + limit)
        .map(
          ({
            teammates,
            saved,
            equipped,
            inactive,
            unknown,
            pair,
            enables,
          }) => ({
            teammates,
            saved,
            equipped,
            inactive,
            unknown,
            pair,
            enables: enables.length ? enables : undefined,
          })
        )
      return {
        target: anchor.agent,
        total: rows.length,
        candidates,
        nextOffset:
          offset + candidates.length < rows.length
            ? offset + candidates.length
            : null,
      }
    })
  return {
    gameVersion,
    mechanicsVersion,
    agents,
    savedSquads: db.namedSquads.values.filter((s) =>
      s.agents.every((k) => roster.includes(k))
    ),
    targets,
    offset,
    guidance:
      'Membership checklist only. Saved trios first, then an equipped teammate trigger for the target if known, a same-specialty option without known ineligibility and varied specialty pairs. Within each group prefer complete gear, fewer ineligible then unknown abilities, level, Core and stable keys. Page by target for all unordered pairs. Test multiple anchors per specialty and competing supports in compare_squads. Include player requests and saved teams. Disclose untested options. Order does not predict performance or buff uptime.',
  }
}
