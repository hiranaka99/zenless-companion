import {
  compile,
  compileTagMapKeys,
  detach,
  prod,
  read,
  reread,
} from '@zenless-companion/pando/engine'
import { Calculator, indexFormulas } from './calculator'

it('detaches a shared stat once across hits and keeps hit-specific bonuses', () => {
  const keys = compileTagMapKeys([
    { category: 'name', values: new Set(['first', 'second', 'boosted']) },
    { category: 'q', values: new Set(['power', 'gear', 'input']) },
  ])
  const calc = new Calculator(
    keys,
    indexFormulas(keys, [
      { tag: { q: 'power' }, value: prod(2, read({ q: 'gear' })) },
      { tag: { q: 'gear' }, value: reread({ q: 'input' }) },
      {
        tag: { q: 'power', name: 'boosted' },
        value: prod(3, read({ q: 'gear' })),
      },
    ])
  )
  const hits = detach(
    ['first', 'second', 'boosted'].map((name) =>
      read({ name, q: 'power' }, 'sum')
    ),
    calc,
    (tag) => (tag['q'] === 'input' ? { q: 'input' } : undefined)
  )
  expect(compile(hits, 'q', 1)([{ input: 4 }])).toEqual([8, 8, 20])
  expect(hits[0]).toBe(hits[1])
})
