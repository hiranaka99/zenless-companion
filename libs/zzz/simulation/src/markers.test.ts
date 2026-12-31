import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  actionKind,
  type CombatEvent,
  type CombatHit,
  type HitResult,
  type RotationResult,
} from '@zenless-companion/zzz/formula'
import { fightMarkers } from './markers.js'

type Entry = { event: CombatEvent; hit?: HitResult; origin?: number }

const markersOf = (entries: Entry[]) =>
  fightMarkers(
    {
      ledger: entries as unknown as RotationResult['ledger'],
      origins: entries.map(({ origin }) => origin),
    },
    (id) => {
      const name = id.split('.')[1]
      const kind = actionKind(name)
      const row = name.replace(/\d(st|nd)Hit$/, '')
      return { id, row: `${row}_0`, ...(kind && { kind }) }
    }
  )

const action = (
  atMs: number,
  origin: number,
  key: string,
  kind?: Extract<CombatEvent, { type: 'action' }>['kind'],
  costs = {}
): Entry => {
  const actor = key.split('.')[0] as CharacterKey
  return { event: { type: 'action', atMs, actor, key, kind, costs }, origin }
}
const hit = (
  atMs: number,
  owner: CharacterKey,
  name: string,
  damage: number,
  {
    attribute,
    origin,
    ...more
  }: Partial<CombatHit> & Pick<Entry, 'origin'> & { attribute?: string } = {}
): Entry => ({
  event: {
    type: 'hit',
    atMs,
    owner,
    formula: { sheet: owner, name, dim: 'anomalyDmg' },
    ...more,
  },
  hit: { damage, attribute },
  origin,
})

describe('reactions', () => {
  it('credits Disorder and Vortex, with the attribute of their damage', () => {
    expect(
      markersOf([
        hit(1, 'Burnice', 'disorderDmgInst_fire', 10, {
          attribute: 'fire',
          creditTo: 'Jane',
        }),
        hit(2, 'Miyabi', 'vortexDmgInst_frost', 20, { attribute: 'ice' }),
      ])
    ).toEqual([
      {
        type: 'reaction',
        kind: 'disorder',
        atMs: 1,
        actor: 'Jane',
        attribute: 'fire',
        damage: 10,
      },
      {
        type: 'reaction',
        kind: 'vortex',
        atMs: 2,
        actor: 'Miyabi',
        attribute: 'ice',
        damage: 20,
      },
    ])
  })

  it('knows the Polarity Disorders of Yanagi and Nangong Yu', () => {
    const setting = (actor: CharacterKey, condition: string, value: number) => [
      { actor, condition, value },
    ]
    expect(
      markersOf([
        hit(1, 'Jane', 'disorderDmgInst_physical', 10, {
          attribute: 'physical',
          creditTo: 'Yanagi',
          settings: setting('Yanagi', 'polarityDisorder', 1),
        }),
        // 6 is Frost, which deals Ice DMG.
        hit(2, 'NangongYu', 'polarityDisorder_dmg', 20, {
          creditTo: 'NangongYu',
          settings: setting('NangongYu', 'enemyAnomaly', 6),
        }),
      ])
    ).toMatchObject([
      { kind: 'polarityDisorder', actor: 'Yanagi', attribute: 'physical' },
      { kind: 'polarityDisorder', actor: 'NangongYu', attribute: 'ice' },
    ])
  })

  it('leaves out Anomalies that tick, Windswept and Abloom', () => {
    const anomaly = (owner: CharacterKey, attribute: string) =>
      hit(1, owner, 'anomalyDmgInst', 10, { attribute })
    expect(
      markersOf([
        anomaly('Jane', 'physical'),
        anomaly('Miyabi', 'ice'),
        hit(1, 'Miyabi', 'core_frostburnBreak_dmg', 10, {
          attribute: 'ice',
          automatic: true,
        }),
        anomaly('Burnice', 'fire'),
        anomaly('Yanagi', 'electric'),
        anomaly('Vivian', 'ether'),
        anomaly('Velina', 'wind'),
        hit(1, 'Jane', 'coreAbloomDmg', 10, { attribute: 'physical' }),
      ])
    ).toMatchObject([
      { kind: 'assault', attribute: 'physical' },
      { kind: 'shatter', attribute: 'ice' },
      { kind: 'frostburnBreak', attribute: 'ice' },
    ])
  })
})

describe('skills', () => {
  const thrust = 'Yanagi.EXSpecialAttackGekkaRutenThrustAttack'
  const downward = 'Yanagi.EXSpecialAttackGekkaRutenDownwardAttack'
  const energy = { energy: 40 }

  it('adds up what a use dealt, also after a switch', () => {
    const row = 'UltimateRaieiTenge_0'
    expect(
      markersOf([
        action(0, 0, 'Yanagi.UltimateRaieiTenge', 'ult', { decibels: 3000 }),
        hit(100, 'Yanagi', row, 10, { origin: 0 }),
        action(200, 1, 'Jane.BasicAttackDancingBlades1stHit', 'basic'),
        hit(300, 'Jane', 'BasicAttackDancingBlades_0', 20, { origin: 1 }),
        hit(400, 'Yanagi', row, 30, { origin: 0 }),
        hit(500, 'Burnice', 'core_afterburn_dmg', 40, {
          origin: 0,
          automatic: true,
        }),
        hit(600, 'Yanagi', row, 50),
      ])
    ).toEqual([
      {
        type: 'skill',
        atMs: 0,
        actor: 'Yanagi',
        move: { id: 'Yanagi.UltimateRaieiTenge', row, kind: 'ult' },
        count: 1,
        damage: 40,
      },
      {
        type: 'skill',
        atMs: 200,
        actor: 'Jane',
        move: {
          id: 'Jane.BasicAttackDancingBlades1stHit',
          row: 'BasicAttackDancingBlades_0',
          kind: 'basic',
        },
        count: 1,
        damage: 20,
      },
    ])
  })

  it('counts the paid parts of a run', () => {
    const [marker, ...others] = markersOf([
      action(0, 0, thrust, 'exSpecial', energy),
      hit(100, 'Yanagi', 'EXSpecialAttackGekkaRuten_0', 10, { origin: 0 }),
      action(200, 1, downward, 'exSpecial'),
      hit(300, 'Yanagi', 'EXSpecialAttackGekkaRuten_1', 20, { origin: 1 }),
      action(400, 2, thrust, 'exSpecial', energy),
      action(600, 3, downward, 'exSpecial'),
    ])
    expect(marker).toMatchObject({ move: { id: thrust }, count: 2, damage: 30 })
    expect(others).toEqual([])
    // The free part can also come first.
    expect(
      markersOf([
        action(0, 0, 'Burnice.EXSpecialAttackSpray', 'exSpecial'),
        action(1, 1, 'Burnice.EXSpecialAttackBlast', 'exSpecial', energy),
      ])
    ).toMatchObject([{ count: 1 }])
  })

  it('counts every Chain Attack, since they are free', () => {
    const chain = 'Evelyn.ChainAttackLunaluxSnare'
    expect(
      markersOf([action(0, 0, chain, 'chain'), action(1, 1, chain, 'chain')])
    ).toMatchObject([{ atMs: 0, count: 2 }])
  })

  it('counts the hits of one Basic Attack, but not another skill', () => {
    const kagen = (atMs: number, hit: string) =>
      action(atMs, atMs, `Yanagi.StanceKagen${hit}Hit`)
    expect(
      markersOf([
        kagen(0, '1st'),
        kagen(1, '2nd'),
        action(2, 2, 'Yanagi.BasicAttackTsukuyomiKagura1stHit', 'basic'),
        action(3, 3, 'Yanagi.DashAttackFleetingFlight', 'dash'),
      ])
    ).toMatchObject([
      { atMs: 0, count: 2 },
      { atMs: 2, count: 1 },
      { atMs: 3, count: 1 },
    ])
  })

  it('ends a run with another member or another kind of action', () => {
    const others = [
      action(1, 1, 'Jane.EXSpecialAttackAerialSweepOnslaught', 'exSpecial'),
      action(1, 1, 'Yanagi.UltimateRaieiTenge', 'ult'),
      action(1, 1, 'Yanagi.BasicAttackTsukuyomiKagura', 'basic'),
      action(1, 1, 'Yanagi.AssistNoDamage'),
    ]
    for (const other of others)
      expect(
        markersOf([
          action(0, 0, thrust, 'exSpecial', energy),
          other,
          action(2, 2, thrust, 'exSpecial', energy),
        ]).filter((m) => m.type === 'skill' && m.move.id === thrust)
      ).toMatchObject([
        { atMs: 0, count: 1 },
        { atMs: 2, count: 1 },
      ])
  })
})
