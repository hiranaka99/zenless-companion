import { range } from './array'

describe('test @zenless-companion/util/array', () => {
  it('test range', () => {
    expect(range(0, 0)).toEqual([0])
    expect(range(0, 10, 4)).toEqual([0, 4, 8])
  })
})
