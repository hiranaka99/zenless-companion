import { setDebugMode } from '@zenless-companion/pando/engine'
import type { Tag } from '@zenless-companion/zzz/formula'
import { loadFormulaSheets } from '@zenless-companion/zzz/formula'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { tagFieldSubset } from './tagFieldMap'

// The dev server runs in debug mode, where an unregistered tag value throws.
beforeAll(async () => {
  setDebugMode(true)
  await loadFormulaSheets(['Alice'], [])
})
afterAll(() => setDebugMode(false))

const sharp: Tag = {
  et: 'own',
  qt: 'formula',
  q: 'sharpDmg',
  attribute: 'electric',
  damageType1: 'basic',
}

describe('tagFieldSubset with no Armorer sheet loaded', () => {
  it('still titles generic Sharp damage', () => {
    expect(
      tagFieldSubset({ ...sharp, name: 'sharpDmgInst' }).map(
        ({ fieldRef }) => fieldRef['name']
      )
    ).toContain('sharpDmgInst')
  })

  it('does not match a generic title to an unnamed tag', () => {
    expect(tagFieldSubset(sharp)).toEqual([])
  })
})
