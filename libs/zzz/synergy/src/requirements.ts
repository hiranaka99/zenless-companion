import {
  allSpecialtyKeys,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import generated from '../../dm-localization/assets/locales/en/charCapabilities_gen.json'
import requirements from '../../dm-localization/assets/locales/en/charRequirements_gen.json'

const capabilities: Partial<
  Record<CharacterKey, { baseRequirement?: string; defensiveAssist?: boolean }>
> = generated
export type Progression = Partial<
  Record<CharacterKey, { potential?: number; mindscape?: number }>
>

export function hasDefensiveAlly(
  agent: CharacterKey,
  members: readonly CharacterKey[]
) {
  const others = members
    .filter((k) => k !== agent)
    .map((k) => capabilities[k]?.defensiveAssist)
  return others.includes(true)
    ? true
    : others.includes(undefined)
      ? null
      : false
}

export function abilityGate(
  agent: CharacterKey,
  members: readonly CharacterKey[],
  progression: Progression = {}
) {
  const enhanced = requirements[agent] ?? ''
  const base = capabilities[agent]?.baseRequirement
  const potential = progression[agent]?.potential
  if (base && potential === undefined) {
    const eligible = requirementMet(agent, members, base)
    return {
      agent,
      requirement: `Base · ${base} / Enhanced · ${enhanced}`,
      eligible:
        eligible === requirementMet(agent, members, enhanced) ? eligible : null,
    }
  }
  const requirement = base && potential === 0 ? base : enhanced
  return {
    agent,
    requirement,
    eligible: requirementMet(agent, members, requirement),
  }
}

// English ability text is generated from the same version as the calculator.
// Parse only supported lineup requirements. Never infer combat uptime from them.
export function requirementMet(
  agent: CharacterKey,
  members: readonly CharacterKey[],
  requirement: string
) {
  const line = requirement.toLowerCase()
  const self = getCharacterMeta(agent)
  const allies = members.filter((k) => k !== agent).map(getCharacterMeta)
  const gate =
    line.match(/^when another character in your squad (.+):$/)?.[1] ??
    line.match(/^when another (\w+) character is in your squad:$/)?.[1]
  if (!gate) return null
  const tokens = gate
    .replace(/shares the same /g, '')
    .replace(/is an? /g, '')
    .replace(/ character/g, '')
    .split(/,? or |, /)
  let unknown = false
  for (const token of tokens) {
    if (token === 'can activate defensive assist') {
      const match = hasDefensiveAlly(agent, members)
      if (match) return true
      if (match === null) unknown = true
    } else if (token === 'attribute' || token === 'faction') {
      if (allies.some((other) => other[token] === self[token])) return true
    } else if (allSpecialtyKeys.some((role) => role === token)) {
      if (allies.some((other) => other.specialty === token)) return true
    } else unknown = true
  }
  return unknown ? null : false
}
