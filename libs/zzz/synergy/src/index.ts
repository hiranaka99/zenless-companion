import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import english from '../../localization/assets/locales/en/synergy.json'
import { abilityGate, type Progression } from './requirements'
import { canTriggerGaze } from './sunnaTimeline'
import { veilSources } from './veilTimeline'

export {
  abilityGate,
  hasDefensiveAlly,
  type Progression,
  requirementMet,
} from './requirements'
export * from './veilTimeline'

type Mechanic = keyof typeof english.effects
type Event = 'activateEtherVeil' | 'triggerMaim'

// ZZZ 3.4. The line numbers identify skill text in the pinned character files.
// An activation is an event. Being inside a Veil or extending one is not proof
// of a new activation. Do not infer the frequency from condition toggles.
export const mechanicsVersion = '3.4'
const revision = 'c89ce79abd9abf83c8e90df0a22bbc9ca4df860f'
function source(key: CharacterKey, line: number) {
  return `https://github.com/genshin-optimizer/zzz-hakushin-data/blob/${revision}/character/${getCharacterMeta(key).id}.json#L${line}`
}
const providers: Record<Event, Partial<Record<CharacterKey, number>>> = {
  activateEtherVeil: Object.fromEntries(
    Object.entries(veilSources).map(([agent, source]) => [agent, source.line])
  ),
  triggerMaim: { Claret: 2018, Sunbringer: 2721 },
}

type Rule = {
  owner: CharacterKey
  line: number
  event?: Event
  teammatesOnly?: boolean
  additional?: boolean
  condition?: string
  coverage: 'outside' | 'conditional' | 'modeled' | 'selectable'
}
const rules: Record<Mechanic, Rule> = {
  swordForce: {
    owner: 'YeShunguang',
    line: 2573,
    event: 'activateEtherVeil',
    teammatesOnly: true,
    additional: true,
    coverage: 'outside',
  },
  counterpoint: {
    owner: 'Sunna',
    line: 1570,
    additional: true,
    condition: 'daydreamersCounterpoint',
    coverage: 'conditional',
  },
  catsGaze: { owner: 'Sunna', line: 1569, coverage: 'selectable' },
  focusedGaze: {
    owner: 'Sunna',
    line: 1703,
    condition: 'focusedCreation',
    coverage: 'conditional',
  },
  ultimate: { owner: 'Dialyn', line: 1696, coverage: 'outside' },
  chain: { owner: 'AstraYao', line: 1268, coverage: 'outside' },
  wishfire: {
    owner: 'Sunbringer',
    line: 2721,
    event: 'triggerMaim',
    teammatesOnly: true,
    coverage: 'outside',
  },
  energy: {
    owner: 'Robin',
    line: 1477,
    event: 'triggerMaim',
    coverage: 'outside',
  },
  bloom: {
    owner: 'Remielle',
    line: 1692,
    additional: true,
    coverage: 'modeled',
  },
  fandom: {
    owner: 'Aria',
    line: 1811,
    event: 'activateEtherVeil',
    additional: true,
    coverage: 'outside',
  },
}

const ids = Object.keys(rules) as Mechanic[]
const hasSource = (rule: Rule, key: CharacterKey) =>
  !!rule.event &&
  (!rule.teammatesOnly || rule.owner !== key) &&
  !!providers[rule.event][key]

// Cheap membership check for the roster-wide shortlist. A match earns a
// place to test, never a bonus to an Agent's damage or ranking.
export function enablingEvents(
  target: CharacterKey,
  members: readonly CharacterKey[],
  eligible: boolean | null
) {
  return ids.filter((id) => {
    if (id === 'catsGaze')
      return (
        members.includes('Sunna') &&
        (target === 'Sunna'
          ? members.some(canTriggerGaze)
          : canTriggerGaze(target))
      )
    const rule = rules[id]
    return (
      rule.owner === target &&
      rule.event &&
      (!rule.additional || eligible === true) &&
      members.some((k) => k !== target && hasSource(rule, k))
    )
  })
}
export function interactions(
  members: readonly CharacterKey[],
  progression: Progression = {}
) {
  return ids
    .filter(
      (id) =>
        members.includes(rules[id].owner) &&
        (id !== 'focusedGaze' || progression.Sunna?.mindscape === 6)
    )
    .map((id) => {
      const r = rules[id]
      const enabled = r.additional
        ? abilityGate(r.owner, members, progression).eligible
        : true
      // These Agents supply the triggering hits and own their damage.
      const sources =
        id === 'catsGaze'
          ? members.filter(canTriggerGaze)
          : members.filter((k) => hasSource(r, k))
      const status =
        enabled === null
          ? 'unknown'
          : !enabled
            ? 'blocked'
            : (r.event || id === 'catsGaze') && !sources.length
              ? 'missing'
              : 'available'
      const anomalyCount =
        id === 'bloom'
          ? members.filter((k) => getCharacterMeta(k).specialty === 'anomaly')
              .length
          : undefined
      return {
        id,
        owner: r.owner,
        ...english.effects[id],
        status,
        event: r.event,
        sources,
        source: source(r.owner, r.line),
        evidence: sources.map((k) =>
          id === 'catsGaze'
            ? source(r.owner, r.line)
            : source(k, providers[r.event!][k]!)
        ),
        coverage: r.coverage,
        condition: r.condition,
        anomalyCount,
      } as const
    })
}
export type Interaction = ReturnType<typeof interactions>[number]
export function changesBetween(
  before: readonly Interaction[],
  after: readonly Interaction[]
) {
  const active = (list: readonly Interaction[], id: Mechanic) =>
    list.find((m) => m.id === id && m.status === 'available')
  return ids.flatMap((id) => {
    const a = active(before, id)
    const b = active(after, id)
    const effect = a ?? b
    if (!effect) return []
    const kind = !b
      ? 'lost'
      : !a
        ? 'gained'
        : a.anomalyCount !== b.anomalyCount
          ? 'tier'
          : a.sources.some((k) => !b.sources.includes(k)) ||
              b.sources.some((k) => !a.sources.includes(k))
            ? 'retained'
            : undefined
    if (!kind) return []
    return [
      {
        kind,
        id,
        owner: effect.owner,
        title: effect.title,
        coverage: effect.coverage,
        event: effect.event,
        before: a?.sources,
        after: b?.sources,
        fromTier: a?.anomalyCount,
        toTier: b?.anomalyCount,
      } as const,
    ]
  })
}
export type InteractionChange = ReturnType<typeof changesBetween>[number]

// Consider only effects on existing members. The incoming Agent's own
// mechanics alone are not evidence of synergy with this squad.
export function teammateOptions(
  members: readonly CharacterKey[],
  candidates: readonly CharacterKey[],
  progression: Progression = {}
) {
  if (!members.length || members.length >= 3) return []
  const before = interactions(members, progression)
  const missing = members.filter(
    (k) => abilityGate(k, members, progression).eligible === false
  )
  return candidates.flatMap((agent) => {
    if (members.includes(agent)) return []
    const next = [...members, agent]
    const enabled = changesBetween(
      before,
      interactions(next, progression)
    ).filter(
      (c) =>
        (members.includes(c.owner) || c.id === 'catsGaze') &&
        (c.kind === 'gained' || c.kind === 'tier')
    )
    const activates = missing.filter(
      (k) => abilityGate(k, next, progression).eligible === true
    )
    return enabled.length || activates.length
      ? [{ agent, enabled, activates }]
      : []
  })
}
