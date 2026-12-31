import { own } from '../util'
import { squad } from './testSquad'

const key = 'Remielle' as const
/** Daze of the second Phase Flow attack, relative to her Impact */
function dazeOf(mates: readonly ('Jane' | 'Vivian')[], phaseFlow: number) {
  const { calc } = squad([
    { key, conds: { phaseFlow } },
    ...mates.map((mate) => ({ key: mate })),
  ])
  const view = calc.withTag({ src: key, dst: key })
  const row = view
    .listFormulas(own.listing.formulas)
    .find(({ tag }) => tag.name === 'phaseFlow2' && tag.q === 'dazeBuildup')!
  const level = view.compute(own.char.special).val
  const base =
    view.compute(own.final.impact).val * (3.782 + 0.172 * (level - 1))
  return view.compute(row).val / base
}

// Invitation to Bloom raises her Daze "while in the Phase Flow state", and her
// attacks there can't happen outside of it.
it('gives the Phase Flow attacks their Daze bonus exactly once', () => {
  expect(dazeOf([], 0)).toBeCloseTo(1, 8)
  const bonus = dazeOf(['Jane', 'Vivian'], 1)
  expect(bonus).toBeGreaterThan(1)
  for (const phaseFlow of [0, 2])
    expect(dazeOf(['Jane', 'Vivian'], phaseFlow)).toBeCloseTo(bonus, 8)
})
