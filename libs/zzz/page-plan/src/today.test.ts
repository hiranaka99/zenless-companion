import { upgradeItems } from '@zenless-companion/zzz/stats/upgrades'
import { allExpKeys, type Material } from './costs'
import { materialIcon } from './materialIcon'
import { farmToday } from './today'

const missing = (costs: Record<string, number>): Material[] =>
  Object.entries(costs).map(([id, missing]) => ({
    id,
    needed: missing,
    owned: 0,
    missing,
  }))

describe('what to farm today', () => {
  it('fills the Battery in the order of the plans, Dennies last', () => {
    const plans = [
      {
        agent: 'Anby' as const,
        materials: missing({
          // 2 cards.
          10: 50_000,
          // 10,800 for each card, so 3.
          agentExp: 30_000,
          // 2 + 3 × 3 + 9 = 20 of the lowest, 15 for each card, so 2.
          100113: 2,
          100123: 3,
          100133: 1,
        }),
      },
      { agent: 'Ellen' as const, materials: missing({ 110501: 11 }) },
    ]
    expect(farmToday(plans, 240)).toEqual([
      {
        agents: ['Anby'],
        stage: 'basic',
        batteryToday: 60,
        batteryNeeded: 60,
        needed: [{ id: 'agentExp', count: 30_000 }],
      },
      {
        agents: ['Anby'],
        stage: 'skill',
        batteryToday: 40,
        batteryNeeded: 40,
        needed: [
          { id: '100133', count: 1 },
          { id: '100123', count: 3 },
          { id: '100113', count: 2 },
        ],
      },
      {
        agents: ['Anby'],
        stage: 'basic',
        batteryToday: 40,
        batteryNeeded: 40,
        needed: [{ id: '10', count: 50_000 }],
      },
      // 3 fights of 40 are missing, but only 100 is left.
      {
        agents: ['Ellen'],
        stage: 'expert',
        batteryToday: 80,
        batteryNeeded: 120,
        needed: [{ id: '110501', count: 11 }],
      },
    ])
  })

  it('adds up what Agents share before it rounds up', () => {
    // 10 and 10 and 5 of 15 a card: two cards for all three.
    expect(
      farmToday(
        [
          { agent: 'Anby', materials: missing({ 100113: 10 }) },
          { agent: 'Soldier0Anby', materials: missing({ 100113: 10 }) },
          { agent: 'Grace', materials: missing({ 100113: 2, 100123: 1 }) },
        ],
        40
      )
    ).toEqual([
      {
        agents: ['Anby', 'Soldier0Anby', 'Grace'],
        stage: 'skill',
        batteryToday: 40,
        batteryNeeded: 40,
        needed: [
          { id: '100123', count: 1 },
          { id: '100113', count: 22 },
        ],
      },
    ])
  })

  it('rounds shared materials once even when only some runs fit today', () => {
    const plans = [
      { agent: 'Anby' as const, materials: missing({ 100113: 10 }) },
      { agent: 'Grace' as const, materials: missing({ 100123: 12 }) },
    ]
    // 10 + 36 in the lowest rank takes four cards, two of which fit today.
    expect(farmToday(plans, 50)).toEqual([
      {
        agents: ['Anby', 'Grace'],
        stage: 'skill',
        batteryToday: 40,
        batteryNeeded: 80,
        needed: [
          { id: '100123', count: 12 },
          { id: '100113', count: 10 },
        ],
      },
    ])
  })

  it('spends a rest on the next stage that it covers', () => {
    const plans = [
      { agent: 'Anby' as const, materials: missing({ 110501: 5 }) },
      { agent: 'Ellen' as const, materials: missing({ 10: 1 }) },
    ]
    expect(farmToday(plans, 39)).toEqual([
      {
        agents: ['Ellen'],
        stage: 'basic',
        batteryToday: 20,
        batteryNeeded: 20,
        needed: [{ id: '10', count: 1 }],
      },
    ])
    expect(farmToday(plans, 19)).toEqual([])
  })

  it('shares the weekly fights, and leaves out what no stage drops', () => {
    const plans = [
      { agent: 'Anby' as const, materials: missing({ 110001: 2, 100941: 5 }) },
      { agent: 'Ellen' as const, materials: missing({ 110002: 4 }) },
    ]
    const anby = {
      agents: ['Anby'],
      stage: 'hunt',
      needed: [{ id: '110001', count: 2 }],
    }
    expect(farmToday(plans, 0)).toEqual([
      { ...anby, fights: 2 },
      {
        agents: ['Ellen'],
        stage: 'hunt',
        fights: 1,
        needed: [{ id: '110002', count: 4 }],
      },
    ])
    expect(farmToday(plans, 0, 1)).toEqual([{ ...anby, fights: 1 }])
    expect(farmToday(plans, 0, 0)).toEqual([])
  })
})

it('has a picture of every material', () => {
  // Otherwise run tools/scripts/upgrade-items.mjs.
  const ids = [...Object.keys(upgradeItems), ...allExpKeys]
  expect(ids.filter((id) => !materialIcon(id))).toEqual([])
})
