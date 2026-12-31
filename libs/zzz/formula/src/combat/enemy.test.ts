import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { type Enemy, enemyEvents, recordedEnemy, trackEnemy } from './enemy'
import type { CombatEvent, HitResult } from './replay'

const enemy: Enemy = {
  daze: 100,
  stunMs: 5000,
  buildup: { physical: [400, 800], wind: [150, 270, 300], other: [300, 600] },
  chainAttacks: 3,
  attackEveryMs: 20000,
}
const hit = (
  atMs: number,
  owner: CharacterKey,
  result: Partial<HitResult>
): { event: CombatEvent & { type: 'hit' }; hit: HitResult } => ({
  event: {
    type: 'hit',
    atMs,
    owner,
    formula: { sheet: owner, name: 'row', dim: 'standardDmg' },
  },
  hit: { damage: 1, ...result },
})
/** Buildup as in game. The formulas count in hundreds */
const builds = (attribute: string, buildup: number) => ({
  attribute,
  buildup: buildup / 100,
})
const seen = (events: ReturnType<typeof enemyEvents>) =>
  events.map((e) =>
    [
      e.atMs,
      e.type,
      e.type === 'hit' ? `${e.owner} ${e.formula.name}` : '',
      e.type === 'hit' ? (e.share ?? 1).toFixed(2) : '',
    ]
      .filter(Boolean)
      .join(' ')
  )

it('stuns when the Daze is full, and collects none during a Stun', () => {
  const daze = (atMs: number) => hit(atMs, 'Lucy', { daze: 60 })
  expect(
    seen(enemyEvents([0, 1000, 2000, 5000, 7000, 8000].map(daze), enemy))
  ).toEqual(['1001 stun', '8001 stun'])
})

it('shares an Anomaly by buildup and raises the next threshold', () => {
  const ledger = [
    hit(0, 'Piper', builds('physical', 100)),
    hit(1000, 'Jane', builds('physical', 300)),
    // 400 is not enough for the second one.
    hit(2000, 'Jane', builds('physical', 400)),
    hit(3000, 'Jane', builds('physical', 400)),
  ]
  expect(seen(enemyEvents(ledger, enemy))).toEqual([
    '1001 anomaly',
    '1001 hit Jane anomalyDmgInst 0.75',
    '1001 hit Piper anomalyDmgInst 0.25',
    '3001 anomaly',
    '3001 hit Jane anomalyDmgInst 1.00',
  ])
})

it('needs less buildup for the first Windswepts', () => {
  const ledger = Array.from({ length: 10 }, (_, i) =>
    hit(1000 * i, 'Velina', builds('wind', 100))
  )
  expect(
    enemyEvents(ledger, enemy).flatMap((e) =>
      e.type === 'anomaly' ? [e.atMs] : []
    )
  ).toEqual([1001, 4001, 7001])
})

it('follows the game table for the boss of the recorded fights', () => {
  const { physical, wind, other } = recordedEnemy.buildup
  expect(wind.slice(0, 4)).toEqual([1875, 3375, 3901.25, 3978.75])
  expect([physical[0], other[0], other.at(-1)]).toEqual([4500, 3750, 4476.25])
})

it('burns until a Disorder, which its owner deals', () => {
  const events = enemyEvents(
    [
      hit(0, 'Lucy', builds('fire', 300)),
      hit(2200, 'Piper', builds('physical', 400)),
    ],
    enemy
  )
  expect(seen(events).filter((e) => e.includes('Lucy'))).toEqual([
    ...[501, 1001, 1501, 2001].map((t) => `${t} hit Lucy anomalyDmgInst 1.00`),
    '2201 hit Lucy disorderDmgInst_fire 1.00',
  ])
  // Burn counts the time in half seconds.
  expect(events.find((e) => e.type === 'hit' && e.elapsedMs)).toMatchObject({
    elapsedMs: 2500,
  })
})

it('ticks Shock only when an attack hits', () => {
  const ledger = [
    hit(0, 'Grace', builds('electric', 300)),
    ...[500, 1200, 4000, 11000].map((t) => hit(t, 'Lucy', {})),
  ]
  expect(seen(enemyEvents(ledger, enemy))).toEqual([
    '1 anomaly',
    '501 hit Grace anomalyDmgInst 1.00',
    '4001 hit Grace anomalyDmgInst 1.00',
  ])
})

it('gives Decibels to whoever causes something, and half to the others', () => {
  const tracker = trackEnemy(enemy, new Set<CharacterKey>(['Lucy']))
  const { event, hit: result } = hit(0, 'Lucy', {
    daze: 100,
    ...builds('fire', 300),
  })
  expect(
    tracker.hit(event, result).filter((e) => e.type === 'gain')
  ).toMatchObject([
    { owner: 'Lucy', key: 'decibels', amount: 20, teammates: 0.5 },
    { owner: 'Lucy', key: 'decibels', amount: 170, teammates: 0.5 },
  ])
})

it('keeps Windswept while Vortex takes the other Anomaly away', () => {
  const lasting = (ledger: Parameters<typeof enemyEvents>[0], ms?: number) =>
    enemyEvents(ledger, enemy, undefined, ms).flatMap((e) =>
      e.type === 'anomaly' ? [`${e.attribute} ${e.durationMs}`] : []
    )
  const ledger = [
    hit(0, 'Velina', builds('wind', 150)),
    hit(1000, 'Lucy', builds('fire', 300)),
    hit(2000, 'Piper', builds('physical', 400)),
  ]
  expect(lasting(ledger)).toEqual(['wind 30000', 'fire 1', 'physical 1'])
  expect(lasting(ledger, 50000)[0]).toBe('wind 50000')
  // No Burn is left to tick or to Disorder.
  expect(seen(enemyEvents(ledger, enemy)).join()).not.toMatch(/Lucy|disorder/)
})
