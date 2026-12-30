import { squad } from './testSquad'

const key = 'Piper'

function dmg(mindscape: number, power: number) {
  const { formula } = squad([{ key, mindscape, conds: { power } }])
  return (name: string) => formula(key, `${name}:standardDmg`)
}

// M2: 10% Physical DMG, and 1% more for each stack of Power.
// https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1281.json#L1627
it.each([
  { power: 0, bonus: 0.1 },
  { power: 20, bonus: 0.3 },
])('raises only the smash of the Ultimate at $power Power', (expected) => {
  const { power, bonus } = expected
  const [m0, m2] = [dmg(0, power), dmg(2, power)]
  const ratio = (name: string) => m2(name) / m0(name)
  for (const name of [
    'SpecialAttackOneTrillionTons_0',
    'EXSpecialAttackReallyHeavy_0',
  ])
    expect(ratio(name), name).toBeCloseTo(1 + bonus, 8)
  expect(ratio('EXSpecialAttackEngineSpin_0')).toBeCloseTo(1, 8)
  // The last four of twelve hits deal 39.1815% of the DMG Multiplier.
  expect(ratio('UltimateHoldOnTight_0')).toBeCloseTo(1 + bonus * 0.391815, 8)
})
