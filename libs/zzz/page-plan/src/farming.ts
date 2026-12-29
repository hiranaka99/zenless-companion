import { type Costs, dennyId } from './costs'

// Drops and costs of ZZZ 3.4, from the ZenlessData build
// CNPRODWin3.4.0_R21487683_S21467143_D21467143. `RewardTemplateTb` gives the
// lowest and the highest count of each drop for one Enemy Card or fight. These
// are the ones of the highest difficulty (level 50 for Combat Simulation, 55
// for Expert Challenge):
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/FileCfg/RewardTemplateTb.json#L8844-L11088
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/FileCfg/RewardTemplateTb.json#L14550-L16563

export type Range = { min: number; max: number }

// The dump has no name for the cost of an Enemy Card, so it is from
// https://zenless-zone-zero.fandom.com/wiki/Combat_Simulation?oldid=182679:
// "Each Enemy Card added, will increase the cost of the challenge by 20".
const cardCost = 20
// `BOIOOGICKGN` of the Expert Challenges, such as
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/FileCfg/BossBattleQuestTemplateTb.json#L428
const expertCost = 40

// One every 360 seconds, up to 240:
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/FileCfg/AutoRecoveryConfigTemplateTb.json#L5
export const batteryPerDay = 86_400 / 360

/** Apply the one-time charge once to the whole plan, before rounding to days. */
export function recoveryDays(battery: Range, extraCharge: number): Range {
  const days = (cost: number) =>
    Math.ceil(Math.max(0, cost - extraCharge) / batteryPerDay)
  return { min: days(battery.min), max: days(battery.max) }
}

// "After completing 3 challenges and obtaining the rewards, you can consume 60
// Battery Charge to continue". Each fight drops one of the material.
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/TextMap/TextMap_ENTemplateTb.json#L407936
export const weeklyFights = 3

/** Untracked claims are unknown until the player uses Account's checklist. */
export function remainingClaims(done?: number) {
  return done === undefined ? undefined : Math.max(weeklyFights - done, 0)
}

export const allStageKeys = [
  'basic',
  'promotion',
  'skill',
  'wengine',
  'expert',
] as const
export type StageKey = (typeof allStageKeys)[number]
export type Drop = { stage: StageKey; cost: number; amount: Range }

const drops: Record<string, Drop> = {
  [dennyId]: {
    stage: 'basic',
    cost: cardCost,
    amount: { min: 25_000, max: 25_000 },
  },
  // 3 to 4 Senior and 3 to 4 Official Investigator Logs.
  agentExp: {
    stage: 'basic',
    cost: cardCost,
    amount: { min: 3 * 3000 + 3 * 600, max: 4 * 3000 + 4 * 600 },
  },
  // 4 to 5 W-Engine Energy Modules and 4 to 5 W-Engine Power Supplies.
  wengineExp: {
    stage: 'basic',
    cost: cardCost,
    amount: { min: 4 * 3000 + 4 * 600, max: 5 * 3000 + 5 * 600 },
  },
}

// These have three ranks, and three of one make one of the next, or back:
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/FileCfg/ItemComposeConfigTemplateTb.json
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/FileCfg/ItemDecomposeConfigTemplateTb.json
// So a count of any rank can be given in the lowest one. A card always drops one
// of the highest rank, and some of the middle one.
const inLowest = [1, 3, 9]
const ranked: Record<string, Drop> = {
  '1001': {
    stage: 'skill',
    cost: cardCost,
    amount: { min: 9 + 2 * 3, max: 9 + 3 * 3 },
  },
  '1002': {
    stage: 'promotion',
    cost: cardCost,
    amount: { min: 9 + 1 * 3, max: 9 + 2 * 3 },
  },
  '1010': {
    stage: 'wengine',
    cost: cardCost,
    amount: { min: 9 + 3 * 3, max: 9 + 4 * 3 },
  },
}

/** What to farm for a material. Every rank of a kind has the same target. */
export type Source = {
  target: string
  drop: Drop
  /** What one of the material counts for in `drop.amount`. */
  worth: number
}

/** Missing for a boss material and for what no known stage drops. */
export function sourceOf(id: string): Source | undefined {
  const [group, rank, type] = [id.slice(0, 4), Number(id[4]), id[5]]
  if (drops[id]) return { target: id, drop: drops[id], worth: 1 }
  if (ranked[group])
    return {
      target: group + type,
      drop: ranked[group],
      worth: inLowest[rank - 1],
    }
  if (group === '1105')
    return {
      target: id,
      drop: { stage: 'expert', cost: expertCost, amount: { min: 5, max: 5 } },
      worth: 1,
    }
  return undefined
}

/** A Notorious Hunt fight drops one of these. */
export const isBossMaterial = (id: string) => id.startsWith('1100')

export type Farming = {
  /** Battery Charge by stage. The highest is with the lowest drops. */
  stages: Partial<Record<StageKey, Range>>
  battery: Range
  /** Notorious Hunt fights, which cost no Battery Charge. */
  fights: number
  /** What no known stage drops. */
  uncounted: string[]
}

const addRanges = (a: Range | undefined, b: Range): Range => ({
  min: (a?.min ?? 0) + b.min,
  max: (a?.max ?? 0) + b.max,
})

/** The Battery Charge that it takes to get everything that is missing. */
export function farming(missing: Costs): Farming {
  const amounts = new Map<string, { drop: Drop; amount: number }>()
  const uncounted: string[] = []
  let fights = 0
  for (const [id, count] of Object.entries(missing)) {
    if (!count) continue
    const source = sourceOf(id)
    if (source) {
      const { target, drop, worth } = source
      const amount = (amounts.get(target)?.amount ?? 0) + count * worth
      amounts.set(target, { drop, amount })
    } else if (isBossMaterial(id)) fights += count
    else uncounted.push(id)
  }
  const stages: Farming['stages'] = {}
  for (const { drop, amount } of amounts.values())
    stages[drop.stage] = addRanges(stages[drop.stage], {
      min: Math.ceil(amount / drop.amount.max) * drop.cost,
      max: Math.ceil(amount / drop.amount.min) * drop.cost,
    })
  return {
    stages,
    battery: Object.values(stages).reduce(addRanges, { min: 0, max: 0 }),
    fights,
    uncounted,
  }
}
