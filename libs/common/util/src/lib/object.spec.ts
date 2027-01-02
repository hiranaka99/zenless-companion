import { verifyObjKeys } from './object'

describe('verifyObjKeys', () => {
  test.each([
    ['extra keys', { a: '1', b: '2' }, ['a'], ['b'], []],
    ['missing keys', { a: '1' }, ['a', 'b'], [], ['b']],
  ] as const)(
    'should fail with %s',
    (_name, obj, keys, extraKeys, missingKeys) => {
      expect(() => verifyObjKeys(obj, keys)).toThrow(
        expect.objectContaining({ extraKeys, missingKeys })
      )
    }
  )
  test('should succeed', () => {
    const obj = { a: '1', c: '2' }
    const keys = ['a', 'c']
    expect(() => verifyObjKeys(obj, keys)).not.toThrow()
  })
})
