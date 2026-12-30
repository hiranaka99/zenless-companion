import '../data/testCalculator'
import {
  conditionalEntries,
  loadFormulaSheets,
  own,
  zzzCalculatorWithEntries,
} from '..'
import { squadEntries } from '../data/char/testSquad'
import { rowCompiler, rowReader } from './compiledRows'
import { damageRef } from './damageRef'

const owner = 'Lucy' as const
const formula = damageRef('Soldier11', 'EXSpecialAttackFerventFire_0')

it('agrees with a calculator for every value of the inputs', async () => {
  await loadFormulaSheets(['Soldier11', owner], [], [], [])
  const entries = squadEntries([
    { key: 'Soldier11', stats: [] },
    { key: owner },
  ])
  const cheerOn = conditionalEntries(owner, owner, null)
  const compiled = rowCompiler(
    zzzCalculatorWithEntries(entries),
    ({ qt, q }) => (qt === 'cond' && q === 'cheerOn' ? 'cheerOn' : undefined)
  )
  compiled.prepare([{ owner: 'Soldier11', formula }])
  const damages = [0, 1].map((value) => {
    const calc = zzzCalculatorWithEntries([
      ...entries,
      cheerOn('cheerOn', value),
    ])
    const { damage, daze, buildup } = rowReader(calc, 'Soldier11')(formula)!
    const view = calc.withTag({ src: 'Soldier11', dst: 'Soldier11' })
    const hit = compiled.hit('Soldier11', formula, { cheerOn: value })!
    expect(hit.damage).toBeCloseTo(view.compute(damage).val, 6)
    expect(hit.daze).toBeCloseTo(view.compute(daze!).val, 6)
    expect(hit.buildup).toBeCloseTo(view.compute(buildup!).val, 6)
    expect(compiled.enerRegen('Soldier11', { cheerOn: value })).toBeCloseTo(
      view.compute(own.final.enerRegen).val,
      6
    )
    return hit.damage
  })
  // The buff does something, so the input isn't ignored.
  expect(damages[1]).toBeGreaterThan(damages[0])
})
