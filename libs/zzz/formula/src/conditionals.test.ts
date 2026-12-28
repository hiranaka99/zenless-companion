import { extractCondMetadata } from '@zenless-companion/game-opt/formula'
import {
  allBangbooKeys,
  allCharacterKeys,
  allDiscSetKeys,
  allWengineKeys,
} from '@zenless-companion/zzz/consts'
import { getConditional } from '@zenless-companion/zzz/formula/validation'
import { describe, expect, it } from 'vitest'
import { data } from './data'
import { commonSheets } from './data/util'

describe('saved team conditionals', () => {
  it('matches the source metadata for every sheet', () => {
    const sheets = [
      ...allCharacterKeys,
      ...allDiscSetKeys,
      ...allWengineKeys,
      ...allBangbooKeys,
      ...commonSheets,
    ]
    const source = extractCondMetadata(data, ({ sheet, q }) => ({
      sheet: sheet!,
      name: q!,
    }))
    for (const sheet of sheets) {
      for (const [name, metadata] of Object.entries(source[sheet] ?? {})) {
        expect(getConditional(sheet, name)).toEqual(metadata)
      }
    }
  })
})
