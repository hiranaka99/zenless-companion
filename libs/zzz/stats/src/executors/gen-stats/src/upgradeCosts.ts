import { objMap } from '@zenless-companion/common/util'
import {
  type CharacterKey,
  maxLevel,
  type WengineKey,
  type WengineRarityKey,
  wengineMaxLevel,
} from '@zenless-companion/zzz/consts'
import {
  type CharacterData,
  getCharactersDetailedJSONData,
  getWengineDetailedJSONData,
  type Materials,
  type WengineData,
} from '@zenless-companion/zzz/dm'

/** What the upgrades of an Agent take, each from the one before. */
export type AgentCosts = {
  promotion: Materials[]
  /** From level 1. Each of the five skills costs the same. */
  skill: Materials[]
  /** From none to A, then on to F. */
  core: Materials[]
}
export type UpgradeCosts = {
  /** EXP from each Agent level to the next, starting at level 1. */
  agentExp: number[]
  /** EXP from each W-Engine level to the next, starting at level 0. */
  wengineExp: Record<WengineRarityKey, number[]>
  agents: Record<CharacterKey, AgentCosts>
  /** The materials of each modification. */
  wengines: Record<WengineKey, Materials[]>
}

/** The value that all have in common. A difference needs another format. */
function same<T>(values: T[], name: string): T {
  if (new Set(values.map((value) => JSON.stringify(value))).size !== 1)
    throw new Error(`Upgrade costs: ${name} isn't the same for all`)
  return values[0]
}

function steps(rows: Materials[], count: number, name: string) {
  const used = rows.filter((row) => Object.keys(row).length)
  if (used.length !== count)
    throw new Error(`Upgrade costs: ${name} has ${used.length} steps`)
  return used
}

export function agentCosts(
  { promotionMaterials, skills, cores }: CharacterData,
  key: CharacterKey
): AgentCosts {
  const skill = same(
    Object.values(skills).map(({ Material }) => Object.values(Material)),
    `${key} skills`
  )
  return {
    promotion: steps(promotionMaterials, 5, `${key} promotion`),
    skill: steps(skill, 11, `${key} skill`),
    core: steps(Object.values(cores.Materials), 6, `${key} core`),
  }
}

function levelExp(data: (CharacterData | WengineData)[], count: number) {
  // The last level has a 0, as nothing follows.
  const exp = same(
    data.map(({ levelExp }) => levelExp),
    'EXP'
  ).filter(Boolean)
  if (exp.length !== count)
    throw new Error(`Upgrade costs: EXP for ${exp.length} levels`)
  return exp
}

export function getUpgradeCosts(): UpgradeCosts {
  const agents = getCharactersDetailedJSONData()
  const wengines = getWengineDetailedJSONData()
  const ofRarity = (rarity: WengineRarityKey) =>
    levelExp(
      Object.values(wengines).filter((data) => data.rarity === rarity),
      wengineMaxLevel
    )
  return {
    agentExp: levelExp(Object.values(agents), maxLevel - 1),
    wengineExp: { S: ofRarity('S'), A: ofRarity('A'), B: ofRarity('B') },
    agents: objMap(agents, agentCosts),
    wengines: objMap(wengines, ({ modificationMaterials }, key) =>
      steps(modificationMaterials, 5, key)
    ),
  }
}

export function serializeUpgradeCosts({
  agentExp,
  wengineExp,
  agents,
  wengines,
}: UpgradeCosts) {
  const lines = (rows: Record<string, unknown>) =>
    `{\n${Object.entries(rows)
      .map(([key, row]) => `${JSON.stringify(key)}: ${JSON.stringify(row)}`)
      .join(',\n')}\n}`
  return `{
"agentExp": ${JSON.stringify(agentExp)},
"wengineExp": ${lines(wengineExp)},
"agents": ${lines(agents)},
"wengines": ${lines(wengines)}
}
`
}
