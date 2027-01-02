import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { objKeyMap } from '@zenless-companion/common/util'
import {
  allCharacterKeys,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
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
const mapped = {} as Record<CharacterKey, Groups>
beforeAll(async () => {
  for (const key of allCharacterKeys)
    mapped[key] = (await import(`./mappedStats/char/maps/${key}.ts`)).default
})

type Groups = Record<string, Record<string, readonly unknown[]>>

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

it.each(allCharacterKeys)('names every mapped skill of %s', (key) => {
  const names = Object.values(mapped[key]).flatMap(Object.keys)
  expect(names.length).toBeGreaterThan(0)
  expect(names).not.toContain('')
})
