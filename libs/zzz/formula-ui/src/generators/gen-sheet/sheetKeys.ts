import {
  allCharacterKeys,
  allDiscSetKeys,
  allWengineKeys,
} from '@zenless-companion/zzz/consts'

export const sheetTypes = ['char', 'disc', 'wengine'] as const

export const sheetKeys = {
  char: allCharacterKeys,
  disc: allDiscSetKeys,
  wengine: allWengineKeys,
}
