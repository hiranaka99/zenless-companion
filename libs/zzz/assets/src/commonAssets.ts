import type {
  FactionKey,
  Raritykey,
  SpecialtyKey,
} from '@zenless-companion/zzz/consts'
import faction from './common/faction'
import item from './common/item'
import mindscape from './common/mindscape'
import rarity from './common/rarity'
import skill from './common/skill'
import specialty from './common/specialty'

export function specialtyDefIcon(profKey: SpecialtyKey) {
  return specialty[profKey]
}

export function rarityDefIcon(rarityKey: Raritykey) {
  return rarity[rarityKey]
}

export function factionDefIcon(factionKey: FactionKey) {
  return faction[factionKey]
}

export function commonDefIcon(key: keyof typeof skill) {
  return skill[key]
}

export function itemDefIcon(key: keyof typeof item) {
  return item[key]
}

export function mindscapeDefIcon(ms: 1 | 2 | 3 | 4 | 5 | 6) {
  return mindscape[`m${ms}`]
}
