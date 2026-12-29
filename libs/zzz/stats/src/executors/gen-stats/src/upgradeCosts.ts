import { objMap } from '@zenless-companion/common/util'
import {
  allCharacterKeys,
  allWengineKeys,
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

function intern<T>(values: T[]) {
  const indices = new Map<string, number>()
  return (value: T) => {
    const key = JSON.stringify(value)
    const existing = indices.get(key)
    if (existing !== undefined) return existing
    const index = values.push(value) - 1
    indices.set(key, index)
    return index
  }
}

/**
 * Many upgrades have the same steps and quantities but different materials.
 * A pattern stores [material position, quantity] pairs for each step. A table
 * selects a pattern and supplies its material IDs. The last two arrays index
 * the tables in the same canonical order as the other generated metadata.
 */
export function serializeUpgradeCosts({
  agentExp,
  wengineExp,
  agents,
  wengines,
}: UpgradeCosts) {
  const patterns: number[][][][] = []
  const tables: number[][] = []
  const patternIndex = intern(patterns)
  const tableIndex = intern(tables)
  function table(rows: Materials[]) {
    const ids = [...new Set(rows.flatMap((row) => Object.keys(row)))]
    const pattern = rows.map((row) =>
      Object.entries(row).map(([id, quantity]) => [ids.indexOf(id), quantity])
    )
    return tableIndex([patternIndex(pattern), ...ids.map(Number)])
  }
  const packed = {
    agentExp,
    wengineExp,
    patterns,
    tables,
    agents: allCharacterKeys.map((key) => {
      const { promotion, skill, core } = agents[key]
      return [table(promotion), table(skill), table(core)]
    }),
    wengines: allWengineKeys.map((key) => table(wengines[key])),
  }
  return `${JSON.stringify(packed)}\n`
}
