import { conditionalEntries } from '../util'
import { squad } from './testSquad'

// 3.4 sources and assumptions in docs/combat-events.md.
const key = 'YeShunguang'
const hit = 'BasicAttackEnlightenedMindSplittingCurrents_0:standardDmg'
function damage(
  stunned: number,
  entry: number,
  current: number,
  mindscape = 0,
  outsideVerdict = 0
) {
  return squad(
    [
      { key, mindscape, conds: { verdictEntry: entry, outsideVerdict } },
      { key: 'Sunna', conds: { daydreamersCounterpoint: current } },
    ],
    [conditionalEntries('enemy', key, null)('isStunned', stunned)]
  ).formula(key, hit)
}

it.each([0, 1])(
  'holds the supplied entry snapshot across Counterpoint changes (Stun %i)',
  (stunned) => {
    const base = damage(0, 150, 0)
    expect(damage(stunned, 180, 0) / base).toBeCloseTo(1.8 / 1.5, 6)
    expect(damage(stunned, 150, 1) / base).toBeCloseTo(1, 6)
    expect(damage(stunned, 180, 1) / base).toBeCloseTo(1.8 / 1.5, 6)
    expect(damage(stunned, 0, 1) / base).toBeCloseTo(stunned ? 1.8 / 1.5 : 1, 6)
    expect(damage(stunned, 180, 0, 0, 1) / base).toBeCloseTo(
      stunned ? 1 : 1 / 1.5,
      6
    )
  }
)
it.each([
  [0, 210],
  [4, 300],
])('caps entry at the applicable M%i ceiling', (mindscape, cap) => {
  expect(
    damage(0, 350, 0, mindscape) / damage(0, 100, 0, mindscape)
  ).toBeCloseTo(cap / 100)
})
it('can retain Zhao’s ATK after Wellspring ends without duplicating it', () => {
  const build = (etherVeilWellspring: number, wellspringAtkLingers: number) =>
    squad([
      { key: 'Zhao', conds: { etherVeilWellspring, wellspringAtkLingers } },
      { key: 'Anby' },
    ])
  const base = build(0, 0)
  const tail = build(0, 1)
  expect(tail.final('Anby', 'atk') - base.final('Anby', 'atk')).toBeCloseTo(
    1000
  )
  expect(tail.final('Anby', 'hp')).toBe(base.final('Anby', 'hp'))
  expect(build(1, 1).final('Anby', 'atk')).toBe(tail.final('Anby', 'atk'))
  expect(build(1, 0).final('Anby', 'hp')).toBeGreaterThan(
    tail.final('Anby', 'hp')
  )
})
