import {
  allCharacterKeys,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
import {
  isGenericDmgInstName,
  listingJoinId,
  lookupFormulaRef,
  own,
  ownBuff,
  recommendedTarget,
} from '../..'
import {
  initialStat,
  type SquadMember,
  squad,
  squadCalculator,
} from './testSquad'

/** The value of the Agent's recommended target, or undefined if it isn't listed */
function recommendedValue(
  key: CharacterKey,
  build: Omit<SquadMember, 'key'> = {},
  mates: CharacterKey[] = []
) {
  const id = listingJoinId(lookupFormulaRef(recommendedTarget(key))!.tag)
  const calc = squadCalculator([
    { key, ...build },
    ...mates.map((key) => ({ key })),
  ]).withTag({ src: key, dst: key })
  const read = calc
    .listFormulas(own.listing.formulas)
    .find((read) => listingJoinId(read.tag) === id)
  return read && calc.compute(read).val
}

// Enhanced kits must keep the hit too: nobody chose this target, so it should
// never show up as unavailable
describe.each<[string, Omit<SquadMember, 'key'>]>([
  ['Mindscape 0', {}],
  ['Mindscape 6 and Potential Lv. 6', { mindscape: 6, potential: 6 }],
])('recommended targets alone, with default settings, at %s', (_, build) => {
  it.each(allCharacterKeys)('%s’s is available and above 0', (key) => {
    const ref = recommendedTarget(key)
    expect(isGenericDmgInstName(ref.name)).toBe(false)
    expect(lookupFormulaRef(ref)?.tag).toBeDefined()
    expect(recommendedValue(key, build)).toBeGreaterThan(0)
  })
})

it.each(allCharacterKeys)(
  '%s’s recommended target stays available next to every teammate',
  (key) => {
    const missing = allCharacterKeys.filter(
      (mate) => mate !== key && !recommendedValue(key, {}, [mate])
    )
    expect(missing).toEqual([])
  }
)

// ZZZ 3.4, HakushinData c89ce79. The recommended objective measures what
// one activation would grant, even with no recipient or active switch.
// https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1491.json#L1569-L1653
it('prefers the larger grant over higher combat ATK and ties above the cap', () => {
  const grant = (atk: number, combat = 0, core = 6) =>
    recommendedValue('Sunna', {
      core,
      stats: [
        initialStat('Sunna', 'atk', atk, core),
        ownBuff.combat.atk.add(combat),
      ],
    })
  expect(grant(2000, 2000)).toBeCloseTo(600)
  expect(grant(3000)).toBeCloseTo(900)
  const thresholds = [1750, 2050, 2350, 2650, 2950, 3250, 3500]
  thresholds.forEach((threshold, core) => {
    const cap = threshold * 0.3
    expect(grant(threshold - 1, 400, core)).toBeCloseTo(cap - 0.3)
    expect(grant(threshold, 0, core)).toBeCloseTo(cap)
    expect(grant(threshold + 100, 0, core)).toBeCloseTo(cap)
  })
})

// SU-01. The Veil adds the same independent amount in all three trials.
// https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1491.json#L706
it.each([
  [3500, 0, 4600, 1100],
  [3600, 0, 4700, 1100],
  [3300, 400, 4740, 1040],
])(
  'scores the Core contribution at %i initial ATK and %i extra combat ATK',
  (atk, combat, final, received) => {
    const build = {
      stats: [initialStat('Sunna', 'atk', atk), ownBuff.combat.atk.add(combat)],
      conds: { angelicChordination: 1, etherVeil: 1 },
    }
    const team = squad([{ key: 'Sunna', ...build }, { key: 'Anby' }])
    expect(team.final('Sunna', 'atk')).toBeCloseTo(final)
    expect(team.final('Anby', 'atk') - team.initial('Anby', 'atk')).toBeCloseTo(
      received
    )
    expect(recommendedValue('Sunna', build, ['Anby'])).toBeCloseTo(
      received - 50
    )
  }
)

// Source rows for the 3.4 caps and activation assumptions are linked in
// libs/zzz/docs/recommended-targets.md. Large synthetic inputs saturate them.
it.each([
  ['AstraYao', 1200],
  ['Lucy', 600],
  ['Sunna', 1050],
  ['Yuzuha', 1200],
  ['Soukaku', 500],
  ['PanYinhu', 540],
  ['JuFufu', 0.5],
  ['Seth', 3000],
] as const)('caps %s at the effect of one activation', (key, cap) => {
  for (const atk of [5000, 7000]) {
    expect(
      recommendedValue(key, { stats: [initialStat(key, 'atk', atk)] })
    ).toBeCloseTo(cap)
  }
})

it('uses the current unlocks, Vortex choice and skill levels', () => {
  const stats = [ownBuff.initial.atk.add(6000)]
  expect(recommendedValue('AstraYao', { mindscape: 2, stats })).toBeCloseTo(
    1600
  )
  expect(recommendedValue('PanYinhu', { mindscape: 6, stats })).toBeCloseTo(720)
  expect(recommendedValue('Seth', { mindscape: 1, stats })).toBeCloseTo(3900)
  expect(
    recommendedValue('Soukaku', { conds: { vortexConsumed: 1 }, stats })
  ).toBeCloseTo(1000)
  for (const special of [1, 12]) {
    expect(
      recommendedValue('Lucy', {
        skills: { special },
        stats: [initialStat('Lucy', 'atk', 1000)],
      })
    ).toBeCloseTo(170 + 12 * special)
    expect(
      recommendedValue('Lucia', {
        skills: { special },
        stats: [ownBuff.initial.hp.add(30000)],
      })
    ).toBeCloseTo(612 + 24 * special)
  }
})

it('uses the capped grant for qualified hits and tracks Robin’s progress below the threshold', () => {
  expect(
    recommendedValue('Rina', { stats: [ownBuff.combat.pen_.add(1)] })
  ).toBeCloseTo(0.3)
  expect(
    recommendedValue('Roxy', { stats: [ownBuff.combat.crit_.add(1)] })
  ).toBeCloseTo(0.4)
  expect(
    recommendedValue('Zhao', { stats: [ownBuff.initial.hp.add(30000)] })
  ).toBeCloseTo(0.4)
  expect(
    recommendedValue('Lighter', { stats: [ownBuff.combat.impact.add(400)] })
  ).toBeCloseTo(0.0375)
  expect(
    recommendedValue('Robin', { stats: [ownBuff.initial.hp.add(30000)] })
  ).toBe(26000)
  const base = recommendedValue('Robin')!
  expect(base).toBeLessThan(16000)
  expect(
    recommendedValue('Robin', { stats: [ownBuff.initial.hp.add(200)] })
  ).toBeCloseTo(base + 200)
  expect(
    recommendedValue('Robin', { stats: [ownBuff.combat.hp.add(50000)] })
  ).toBe(base)
})

it.each(['Ben', 'Caesar'] as const)(
  'scores %s’s shield including shield bonuses',
  (key) => {
    const base = recommendedValue(key)!
    expect(
      recommendedValue(key, { stats: [ownBuff.combat.shield_.add(0.2)] })
    ).toBeCloseTo(base * 1.2)
  }
)
