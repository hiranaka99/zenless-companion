import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { objKeyMap } from '@zenless-companion/common/util'
import { allCharacterKeys } from '@zenless-companion/zzz/consts'
import type { CharacterDatum } from './char'
import { getCharacterMeta } from './characterMeta'
import { getCharactersData } from './executors/gen-stats/src/characterData'

const shipped = objKeyMap(
  allCharacterKeys,
  (key): CharacterDatum =>
    JSON.parse(
      readFileSync(join(__dirname, `../Data/Characters/${key}.json`), 'utf8')
    )
)

it('keeps every roster identity and filter field aligned with the combat tables', () => {
  for (const key of allCharacterKeys) {
    const { id, rarity, attribute, specialty, faction } = shipped[key]
    expect(getCharacterMeta(key), key).toEqual({
      id,
      rarity,
      attribute,
      specialty,
      faction,
    })
  }
})

it('ships the generated stats', () => {
  expect(shipped).toEqual(getCharactersData())
})
