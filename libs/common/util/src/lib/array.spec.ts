import { range } from './array'

describe('test @zenless-companion/util/array', () => {
  it('test range', () => {
    expect(range(0, 0)).toEqual([0])
    expect(range(2, 5)).toEqual([2, 3, 4, 5])
    expect(range(3, 1)).toEqual([])
  })
})
