import {
  allSpecialtyKeys,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import requirements from '../../dm-localization/assets/locales/en/charRequirements_gen.json'
export function abilityGate(
  agent: CharacterKey,
  members: readonly CharacterKey[]
) {
  const requirement = requirements[agent] ?? ''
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
    if (token === 'attribute' || token === 'faction') {
      if (allies.some((other) => other[token] === self[token])) return true
    } else if (allSpecialtyKeys.some((role) => role === token)) {
      if (allies.some((other) => other.specialty === token)) return true
    } else unknown = true
  }
  return unknown ? null : false
}
