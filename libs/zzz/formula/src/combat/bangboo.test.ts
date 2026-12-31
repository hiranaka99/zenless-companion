import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { type AttackingBangboo, bangbooAttacks, bangbooHits } from './bangboo'

const squad: CharacterKey[] = ['Soldier11', 'Norma', 'Lucy']
/** What one use of the Active Skill does */
const firstUse = (
  key: AttackingBangboo,
  members: CharacterKey[],
  active = members[0]
) => bangbooHits(key, members)(bangbooAttacks[key].firstMs, active)

it('attacks again and again, and gives every hit once', () => {
  const { firstMs, everyMs, afterMs } = bangbooAttacks.UltraJake
  const hits = bangbooHits('UltraJake', squad)
  const count = (atMs: number) => hits(atMs, 'Lucy').length
  expect(count(firstMs - 1)).toBe(0)
  expect(count(firstMs)).toBe(1)
  expect(count(firstMs)).toBe(0)
  expect(count(firstMs + afterMs[1])).toBe(1)
  // The last hit of the first use and the first one of the second
  expect(count(firstMs + everyMs)).toBe(2)
})

it('uses the values of the game', () => {
  expect(firstUse('UltraJake', squad)).toEqual([
    { attribute: 'fire', buildup: 165, daze: 229 },
  ])
})

it('does more in the squads that the Bangboo asks for', () => {
  const buildup = (key: AttackingBangboo, members: CharacterKey[]) =>
    firstUse(key, members)[0].buildup
  expect(buildup('Luckyboo', ['Jane', 'Lucy'])).toBe(370)
  expect(buildup('Luckyboo', ['Jane', 'Piper'])).toBe(575)
  expect(buildup('PomPom', ['Jane', 'Lucy'])).toBe(360)
  expect(buildup('PomPom', ['Jane', 'Robin'])).toBe(648)
  expect(buildup('PomPom', ['Kafka', 'Lucy'])).toBe(648)
})

it('does more to an enemy with another Attribute Anomaly', () => {
  const { firstMs } = bangbooAttacks.AgentGulliver
  const buildup = (members: CharacterKey[], anomaly?: 'electric' | 'ice') =>
    bangbooHits('AgentGulliver', members)(firstMs, members[0], anomaly)[0]
      .buildup
  expect(buildup(['Miyabi', 'Yanagi'])).toBe(369)
  expect(buildup(['Miyabi', 'Yanagi'], 'electric')).toBe(369)
  expect(buildup(['Miyabi', 'Yanagi'], 'ice')).toBe(812)
  expect(buildup(['Miyabi', 'Lucy'], 'ice')).toBe(369)
})

it('lets the active Agent pick the card of Robin', () => {
  const members: CharacterKey[] = ['Vivian', 'Hugo', 'JuFufu']
  const card = (active: CharacterKey) => firstUse('Robin', members, active)
  expect(card('Vivian')).toEqual([
    { attribute: 'ether', buildup: 1510, daze: 474 },
  ])
  expect(card('Hugo')).toEqual([
    { attribute: 'physical', buildup: 365, daze: 474 },
  ])
  expect(card('JuFufu')).toEqual([
    { attribute: 'physical', buildup: 319, daze: 1102 },
  ])
  // Without a Mockingbird member, it is one of the three by chance.
  expect(firstUse('Robin', squad)).toHaveLength(2)
})
