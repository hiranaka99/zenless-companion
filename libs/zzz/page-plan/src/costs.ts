import {
  allSkillKeys,
  type CharacterKey,
  type MilestoneKey,
  type SkillKey,
  type WengineKey,
} from '@zenless-companion/zzz/consts'
import type {
  ICachedCharacter,
  ICachedWengine,
  UpgradePlan,
} from '@zenless-companion/zzz/db'
import { upgradeCosts } from '@zenless-companion/zzz/stats/upgrades'
import { getWengineStat } from '@zenless-companion/zzz/stats/wengine'

/**
 * How many of each material, by the game's item ID. EXP counts as one material
 * for Agents and one for W-Engines, as several items give it.
 */
export type Costs = Record<string, number>

export const dennyId = '10'
/** What each item gives. ItemTemplateTb: "Provides 3,000 EXP for an Agent." */
const expItems = {
  agentExp: { 300001: 100, 300002: 600, 300003: 3000 },
  wengineExp: { 301001: 100, 301002: 600, 301003: 3000 },
} as const
export const allExpKeys = ['agentExp', 'wengineExp'] as const
export type ExpKey = (typeof allExpKeys)[number]
/** The largest EXP items, to say how many a missing amount is. */
export const largestExpItem = {
  agentExp: { id: '300003', exp: 3000 },
  wengineExp: { id: '301003', exp: 3000 },
} as const

export type AgentLevels = Record<SkillKey, number> & {
  level: number
  promotion: MilestoneKey
  core: number
}
export type WengineLevels = { level: number; modification: MilestoneKey }

/** How the game hands out a new Agent and a new W-Engine. */
export const newAgent: AgentLevels = {
  level: 1,
  promotion: 0,
  core: 0,
  basic: 1,
  dodge: 1,
  assist: 1,
  special: 1,
  chain: 1,
}
export const newWengine: WengineLevels = { level: 0, modification: 0 }

export function addCosts(all: readonly Costs[]): Costs {
  const total: Costs = {}
  for (const costs of all)
    for (const [id, count] of Object.entries(costs))
      total[id] = (total[id] ?? 0) + count
  return total
}

const sum = (numbers: readonly number[]) => numbers.reduce((a, b) => a + b, 0)
const exp = (key: ExpKey, amount: number): Costs =>
  amount ? { [key]: amount } : {}

export function agentCost(
  agent: CharacterKey,
  from: AgentLevels,
  to: AgentLevels
): Costs {
  const { promotion, skill, core } = upgradeCosts.agents[agent]
  return addCosts([
    exp(
      'agentExp',
      sum(upgradeCosts.agentExp.slice(from.level - 1, to.level - 1))
    ),
    ...promotion.slice(from.promotion, to.promotion),
    ...allSkillKeys.flatMap((key) => skill.slice(from[key] - 1, to[key] - 1)),
    ...core.slice(from.core, to.core),
  ])
}

export function wengineCost(
  key: WengineKey,
  from: WengineLevels,
  to: WengineLevels
): Costs {
  const levels = upgradeCosts.wengineExp[getWengineStat(key).rarity]
  return addCosts([
    exp('wengineExp', sum(levels.slice(from.level, to.level))),
    ...upgradeCosts.wengines[key].slice(from.modification, to.modification),
  ])
}

/**
 * The copy of a W-Engine that each plan means: the one the Agent wears, then
 * the highest that nobody wears, then one of another Agent. No copy counts
 * twice.
 */
export function planWengines(
  plans: readonly UpgradePlan[],
  wengines: readonly ICachedWengine[]
) {
  const found = new Map<CharacterKey, ICachedWengine>()
  const wanted = new Map<CharacterKey, WengineKey>()
  for (const { agent, wengine } of plans)
    if (wengine) wanted.set(agent, wengine.key)
  if (!wanted.size) return found

  // Reserve every Agent's own copy before another plan can borrow it.
  const reserved = new Map<CharacterKey, ICachedWengine>()
  const keys = new Set(wanted.values())
  const ranks = new Map<string, ICachedWengine[]>()
  for (const copy of wengines) {
    if (!keys.has(copy.key)) continue
    if (copy.location && wanted.get(copy.location) === copy.key) {
      reserved.set(copy.location, copy)
      continue
    }
    const rank = `${copy.level}/${copy.modification}`
    const group = ranks.get(rank)
    if (group) group.push(copy)
    else ranks.set(rank, [copy])
  }
  for (const agent of wanted.keys()) {
    const own = reserved.get(agent)
    if (own) found.set(agent, own)
  }

  // Only the bounded set of distinct level/modification pairs needs sorting.
  // Fill stacks from the bottom so pop() takes the first copy on a tie.
  const groups = [...ranks.values()].sort(
    ([a], [b]) => a.level - b.level || a.modification - b.modification
  )
  const free = new Map<WengineKey, ICachedWengine[]>()
  const worn = new Map<WengineKey, ICachedWengine[]>()
  for (const group of groups)
    for (const copy of group.reverse()) {
      const byKey = copy.location ? worn : free
      const stack = byKey.get(copy.key)
      if (stack) stack.push(copy)
      else byKey.set(copy.key, [copy])
    }
  for (const [agent, key] of wanted) {
    if (found.has(agent)) continue
    const copy = free.get(key)?.pop() ?? worn.get(key)?.pop()
    if (copy) found.set(agent, copy)
  }
  return found
}

export function planCost(
  plan: UpgradePlan,
  character: ICachedCharacter | undefined,
  wengine: ICachedWengine | undefined
): Costs {
  const agent = agentCost(plan.agent, character ?? newAgent, plan)
  if (!plan.wengine) return agent
  return addCosts([
    agent,
    wengineCost(plan.wengine.key, wengine ?? newWengine, plan.wengine),
  ])
}

export function stockOf(
  items: readonly { id: number; count: number }[]
): Costs {
  const stock: Costs = {}
  for (const { id, count } of items) stock[id] = (stock[id] ?? 0) + count
  for (const key of allExpKeys)
    stock[key] = sum(
      Object.entries(expItems[key]).map(([id, exp]) => (stock[id] ?? 0) * exp)
    )
  return stock
}

export type Material = {
  id: string
  needed: number
  /** What the stock still has for it. */
  owned: number
  missing: number
}

// Dennies, EXP, then each kind of material from its lowest to its highest rank.
function order(id: string) {
  if (id === dennyId) return '0'
  const isExp = allExpKeys.indexOf(id as ExpKey)
  if (isExp !== -1) return `1${isExp}`
  return `2${id.slice(0, 4)}${id[5]}${id[4]}`
}
const byKind = (a: Material, b: Material) =>
  order(a.id) < order(b.id) ? -1 : 1

/** Gives each plan what the ones before it leave, in the order of `needs`. */
export function allocate(needs: readonly Costs[], stock: Costs): Material[][] {
  const left = { ...stock }
  return needs.map((costs) =>
    Object.entries(costs)
      .map(([id, needed]) => {
        const owned = Math.min(needed, left[id] ?? 0)
        left[id] = (left[id] ?? 0) - owned
        return { id, needed, owned, missing: needed - owned }
      })
      .sort(byKind)
  )
}

export function totalMaterials(plans: readonly Material[][]): Material[] {
  const totals = new Map<string, Material>()
  for (const { id, needed, owned, missing } of plans.flat()) {
    const total = totals.get(id) ?? { id, needed: 0, owned: 0, missing: 0 }
    totals.set(id, {
      id,
      needed: total.needed + needed,
      owned: total.owned + owned,
      missing: total.missing + missing,
    })
  }
  return [...totals.values()].sort(byKind)
}
