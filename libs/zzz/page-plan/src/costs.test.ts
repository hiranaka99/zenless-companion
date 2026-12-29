import type { ICachedWengine, UpgradePlan } from '@zenless-companion/zzz/db'
import {
  upgradeCosts,
  upgradeItems,
} from '@zenless-companion/zzz/stats/upgrades'
import {
  type AgentLevels,
  agentCost,
  allocate,
  newAgent,
  newWengine,
  planCost,
  planWengines,
  stockOf,
  totalMaterials,
  wengineCost,
} from './costs'
import { farming, recoveryDays } from './farming'

const max: AgentLevels = {
  level: 60,
  promotion: 5,
  core: 6,
  basic: 12,
  dodge: 12,
  assist: 12,
  special: 12,
  chain: 12,
}

// Added up by hand from ZZZ 3.4, HakushinData c89ce79.
describe('upgrade costs', () => {
  it('raises Anby from nothing to the maximum (character/1011.json)', () => {
    expect(agentCost('Anby', newAgent, max)).toEqual({
      agentExp: 900_000,
      // Promotions 800,000, skills 5 × 500,000, Core Skill 405,000.
      10: 3_705_000,
      100212: 4,
      100222: 12 + 20,
      100232: 10 + 20,
      100113: 5 * (2 + 3),
      100123: 5 * (2 + 3 + 4 + 6),
      100133: 5 * (5 + 8 + 10 + 12 + 15),
      100941: 5,
      110501: 2 + 4 + 9 + 15 + 30,
      110001: 2 + 3 + 4,
    })
  })

  it('counts only the steps that Ellen lacks (character/1191.json)', () => {
    const from: AgentLevels = {
      level: 40,
      promotion: 3,
      core: 3,
      basic: 5,
      dodge: 9,
      assist: 1,
      special: 11,
      chain: 11,
    }
    const to: AgentLevels = {
      level: 60,
      promotion: 5,
      core: 5,
      basic: 9,
      dodge: 7,
      assist: 3,
      special: 12,
      chain: 11,
    }
    expect(agentCost('Ellen', from, to)).toEqual({
      // Lv. 40 to 50 takes 225,000, and Lv. 50 to 60 takes 450,000.
      agentExp: 675_000,
      10:
        200_000 +
        400_000 +
        (12_000 + 18_000 + 45_000 + 67_500) +
        (2_000 + 3_000) +
        135_000 +
        (60_000 + 100_000),
      100231: 10 + 20,
      100112: 2 + 3,
      100122: 4 + 6,
      100132: 5 + 8 + 15,
      100941: 1,
      110501: 9 + 15,
      110001: 2 + 3,
    })
  })

  it('raises Deep Sea Visitor (weapon/14119.json) and Steam Oven', () => {
    expect(
      wengineCost('DeepSeaVisitor', newWengine, { level: 60, modification: 5 })
    ).toEqual({
      wengineExp: 600_000,
      10: 12_000 + 28_000 + 60_000 + 100_000 + 200_000,
      101010: 4,
      101020: 12 + 20,
      101030: 10 + 20,
    })
    // An A-Rank from 50/50 to 60/60.
    expect(
      wengineCost(
        'SteamOven',
        { level: 50, modification: 4 },
        { level: 60, modification: 5 }
      )
    ).toEqual({ wengineExp: 240_000, 10: 160_000, 101031: 16 })
  })

  it('costs nothing once a goal is reached', () => {
    expect(agentCost('Anby', max, { ...max, level: 50, core: 2 })).toEqual({})
  })

  it('has a name for every material', () => {
    // Otherwise run tools/scripts/upgrade-items.mjs.
    const ids = [
      ...Object.values(upgradeCosts.agents).flatMap((agent) =>
        Object.values(agent).flat()
      ),
      ...Object.values(upgradeCosts.wengines).flat(),
    ].flatMap((costs) => Object.keys(costs))
    expect([...new Set(ids)].filter((id) => !upgradeItems[id])).toEqual([])
  })
})

const wengine = (id: string, location: string, level: number) =>
  ({
    id,
    location,
    level,
    key: 'SteamOven',
    modification: 5,
    phase: 1,
    lock: false,
  }) as ICachedWengine
const plan = (agent: UpgradePlan['agent']): UpgradePlan => ({
  agent,
  ...max,
  wengine: { key: 'SteamOven', level: 60, modification: 5 },
})

describe('several plans', () => {
  it('never means the same W-Engine twice', () => {
    const plans = [plan('Anby'), plan('Koleda'), plan('Qingyi'), plan('Lycaon')]
    const found = planWengines(plans, [
      wengine('free', '', 20),
      wengine('better', '', 50),
      wengine('worn', 'Koleda', 10),
    ])
    expect([...found].map(([agent, { id }]) => [agent, id])).toEqual([
      ['Koleda', 'worn'],
      ['Anby', 'better'],
      ['Qingyi', 'free'],
    ])
    expect(planCost(plans[0], undefined, found.get('Anby'))['wengineExp']).toBe(
      240_000
    )
  })

  it('reserves worn copies first, then breaks ties by modification and inventory order', () => {
    const plans = [
      plan('Anby'),
      plan('Koleda'),
      plan('Qingyi'),
      plan('Lycaon'),
      plan('Nicole'),
    ]
    const found = planWengines(plans, [
      { ...wengine('lower', '', 50), modification: 4 },
      wengine('borrowed', 'Billy', 60),
      wengine('first', '', 50),
      wengine('reserved', 'Nicole', 60),
      wengine('second', '', 50),
      { ...wengine('unrelated', '', 60), key: 'DeepSeaVisitor' },
    ])
    expect([...found].map(([agent, { id }]) => [agent, id])).toEqual([
      ['Nicole', 'reserved'],
      ['Anby', 'first'],
      ['Koleda', 'second'],
      ['Qingyi', 'lower'],
      ['Lycaon', 'borrowed'],
    ])
  })

  it('gives the first plan the items, and the rest to the next', () => {
    const stock = stockOf([
      { id: 10, count: 100 },
      { id: 300003, count: 1 },
      { id: 300003, count: 1 },
      { id: 300001, count: 5 },
    ])
    expect(stock).toMatchObject({ 10: 100, agentExp: 6500, wengineExp: 0 })
    const plans = allocate(
      [
        { 10: 70, agentExp: 5000 },
        { agentExp: 4000, 10: 50, 110501: 2 },
      ],
      stock
    )
    expect(plans).toEqual([
      [
        { id: '10', needed: 70, owned: 70, missing: 0 },
        { id: 'agentExp', needed: 5000, owned: 5000, missing: 0 },
      ],
      [
        { id: '10', needed: 50, owned: 30, missing: 20 },
        { id: 'agentExp', needed: 4000, owned: 1500, missing: 2500 },
        { id: '110501', needed: 2, owned: 0, missing: 2 },
      ],
    ])
    expect(totalMaterials(plans)[0]).toEqual({
      id: '10',
      needed: 120,
      owned: 100,
      missing: 20,
    })
    expect(stock['10']).toBe(100)
  })
})

describe('farming', () => {
  it('needs whole cards and fights, with the lowest and highest drops', () => {
    expect(
      farming({
        // 5 cards.
        10: 101_000,
        // 10,800 to 14,400 for each card, so 3 or 4.
        agentExp: 40_000,
        // 4 + 32 × 3 + 30 × 9 = 370 of the lowest, 12 to 15 for each card.
        100212: 4,
        100222: 32,
        100232: 30,
        // 5 for each fight.
        110501: 11,
        110001: 9,
        100941: 5,
      })
    ).toEqual({
      stages: {
        basic: { min: 8 * 20, max: 9 * 20 },
        promotion: { min: 25 * 20, max: 31 * 20 },
        expert: { min: 3 * 40, max: 3 * 40 },
      },
      battery: { min: 780, max: 920 },
      fights: 9,
      uncounted: ['100941'],
    })
  })

  it('applies saved charge once to the total before rounding recovery days', () => {
    const { battery } = farming({ 10: 400_000, agentExp: 100_000 })
    expect(battery).toEqual({ min: 460, max: 520 })
    expect(recoveryDays(battery, 0)).toEqual({ min: 2, max: 3 })
    expect(recoveryDays(battery, 60)).toEqual({ min: 2, max: 2 })
    expect(recoveryDays(battery, 240)).toEqual({ min: 1, max: 2 })
    expect(recoveryDays(battery, 480)).toEqual({ min: 0, max: 1 })
    expect(recoveryDays(battery, 600)).toEqual({ min: 0, max: 0 })
  })

  it('needs nothing for nothing', () => {
    expect(farming({ 10: 0 })).toEqual({
      stages: {},
      battery: { min: 0, max: 0 },
      fights: 0,
      uncounted: [],
    })
  })
})
