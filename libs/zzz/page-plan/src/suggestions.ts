import {
  allSkillKeys,
  type CharacterKey,
  maxLevel,
  wengineMaxLevel,
} from '@zenless-companion/zzz/consts'
import type {
  ICachedCharacter,
  UpgradePlan,
  ZzzDatabase,
} from '@zenless-companion/zzz/db'
import { newAgent } from './costs'

/** Everything up to here takes no Hamster Cage Pass. */
const goalSkill = 11
const goalCore = 6
const lowSkill = 7
const maxSuggestions = 6

/** A goal to start from. The player can change each part of it. */
export function startingPlan(
  { chars, wengines }: ZzzDatabase,
  agent: CharacterKey
): UpgradePlan {
  const character = chars.get(agent)
  const { basic, dodge, assist, special, chain } = character ?? newAgent
  const goal = (level: number) => Math.max(level, goalSkill)
  const wengine = wengines.get(character?.equippedWengine)
  return {
    agent,
    level: maxLevel,
    promotion: 5,
    core: goalCore,
    basic: goal(basic),
    dodge: goal(dodge),
    assist: goal(assist),
    special: goal(special),
    chain: goal(chain),
    ...(wengine && {
      wengine: { key: wengine.key, level: wengineMaxLevel, modification: 5 },
    }),
  }
}

export type Suggestion = {
  agent: CharacterKey
  level: number
  lowestSkill: number
}

/** Agents below Lv. 60, then those with a low skill. The furthest go first. */
export function suggestAgents(
  characters: readonly ICachedCharacter[]
): Suggestion[] {
  return characters
    .map((character) => ({
      agent: character.key,
      level: character.level,
      lowestSkill: Math.min(...allSkillKeys.map((key) => character[key])),
    }))
    .filter(
      ({ level, lowestSkill }) => level < maxLevel || lowestSkill < lowSkill
    )
    .sort(
      (a, b) =>
        Number(a.level === maxLevel) - Number(b.level === maxLevel) ||
        b.level - a.level ||
        b.lowestSkill - a.lowestSkill
    )
    .slice(0, maxSuggestions)
}
