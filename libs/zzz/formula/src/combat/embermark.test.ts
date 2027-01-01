import type { CharacterKey } from '@zenless-companion/zzz/consts'
import dm from '@zenless-companion/zzz/stats/char/Sunbringer'
import { isTimedCondition } from '..'
import { damageRef } from './damageRef'
import { embermarkShares, trackEmbermark } from './embermark'
import { type Enemy, enemyEvents, type SquadAnomalies } from './enemy'
import type { CombatEvent } from './replay'

const blades = 'BasicAttackFlagbearerGatheringBlades_0'
const demise = 'EXSpecialAttackNightburnEternalDarknesssDemise_0'
const torch = 'EXSpecialAttackKindledLightTorchOfEternalDay_0'
const wish = 'UltimateThisWishShallReshapeTheWorld_0'
const maim = 'BasicAttackThornbreak_4'

type Hit = Parameters<ReturnType<typeof trackEmbermark>['hit']>[0]
const hit = (
  atMs: number,
  name: string,
  owner: CharacterKey = 'Sunbringer'
): Hit => ({ type: 'hit', atMs, owner, formula: damageRef(owner, name) })
const last = (atMs: number, name: string): Hit => ({
  ...hit(atMs, name),
  heavy: true,
})
/** When Emberbursts deal damage and how much, if every hit deals 100 */
function bursts(mindscape: number, hits: Hit[]) {
  const embermark = trackEmbermark(mindscape)
  return [
    ...hits.flatMap((event) => embermark.hit(event, 100)),
    ...embermark.release(Number.POSITIVE_INFINITY),
  ].map((event) => {
    if (event.type !== 'hit') throw new Error(event.type)
    return [event.atMs, Math.round(event.stored! * 100) / 100]
  })
}

it('uses the shares of the game', () => {
  expect(embermarkShares).toEqual({
    core: dm.core.embermark_skill_,
    maim: dm.core.embermark_maim_,
    others: dm.m2.embermark_,
    m2: dm.m2.embermark_bonus_,
    m4: dm.m4.embermark_bonus_,
    m6: dm.m6.embermark_,
  })
})

it('stores damage until the last hit of the EX Special Attack', () => {
  expect(
    bursts(0, [
      hit(0, demise),
      hit(100, 'BasicAttackThornbreak_0'),
      hit(200, 'EXSpecialAttackHomeRun_0', 'Lucy'),
      hit(1000, torch),
      last(2000, torch),
      last(5000, torch),
    ])
  ).toEqual([
    [2001, 180],
    [5001, 60],
  ])
})

it('waits for the end of the Ultimate, and takes Maim of any member', () => {
  const claret = 'SpecialAttackBloodbloomOathCleavingGoldAndIron_2'
  expect(
    bursts(0, [
      hit(0, wish),
      hit(1000, maim),
      hit(2000, claret, 'Claret'),
      hit(3000, claret, 'Claret'),
    ])
  ).toEqual([[2030, 140]])
})

it('adds other attacks and a bonus at Mindscape 2', () => {
  const hits = [
    hit(0, 'BasicAttackThornbreak_0'),
    hit(100, maim),
    last(200, torch),
  ]
  expect(bursts(1, hits)).toEqual([[201, 100]])
  // (30% + 40% + 60%) × 1.35
  expect(bursts(2, hits)).toEqual([[201, 175.5]])
})

it('gives the bonus of Mindscape 4 to one attack after Gathering Blades', () => {
  const hits = [
    last(0, torch),
    hit(1000, blades),
    hit(2000, demise),
    hit(3000, torch),
    last(3100, torch),
    hit(4000, blades),
    last(5000, torch),
  ]
  expect(bursts(3, hits).at(1)).toEqual([3101, 324])
  expect(bursts(4, hits)).toEqual([
    [1, 81],
    // 60% × (1.35 + 1.35 + 2 + 2)
    [3101, 402],
    [5001, 162],
  ])
})

it('repeats a part of the Ultimate at Mindscape 6', () => {
  const hits = [hit(0, demise), hit(1000, wish)]
  expect(bursts(5, hits)).toEqual([[3030, 162]])
  // Only what the Ultimate itself added: 80% of 60% × 1.35
  expect(bursts(6, hits)).toEqual([
    [3030, 162],
    [3730, 64.8],
  ])
})

it('deals the Embermark that is left at the end of a fight', () => {
  const enemy: Enemy = {
    daze: 1e9,
    stunMs: 5000,
    buildup: { physical: [1e9], wind: [1e9], other: [1e9] },
    chainAttacks: 1,
    attackEveryMs: 20000,
    parryEveryMs: 20000,
  }
  const burst = (mindscape: number, event: CombatEvent) => {
    const squad: SquadAnomalies = {
      mindscapes: new Map([['Sunbringer', mindscape]]),
      lasts: () => 10000,
      deals: () => true,
      reactions: [],
    }
    const ledger = [{ event, hit: { damage: 100 } }]
    return enemyEvents(ledger, enemy, undefined, squad)
  }
  const [emberburst] = burst(0, hit(0, wish))
  expect(emberburst).toMatchObject({ owner: 'Sunbringer', stored: 60 })
  // An Emberburst leaves no Embermark, not even at Mindscape 2.
  expect(burst(2, emberburst as CombatEvent)).toEqual([])
})

it('replaces what only tells Optimize how much there is', () => {
  const timed = (condition: string) =>
    isTimedCondition('Sunbringer', 'Sunbringer', condition)
  for (const condition of [
    `${wish.slice(0, -2)}_uses`,
    'maimInstances',
    'teammateMaimDmg',
    'devoteesPhantom',
  ])
    expect(timed(condition), condition).toBe(true)
  expect(isTimedCondition('Norma', 'Norma', 'maimInstances')).toBe(false)
})
