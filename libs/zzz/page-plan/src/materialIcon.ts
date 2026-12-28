import { materialAsset } from '@zenless-companion/zzz/assets/materials'
import { largestExpItem } from './costs'
import { isExp } from './names'

/** EXP has the picture of the largest item that gives it. */
export const materialIcon = (id: string) =>
  materialAsset(isExp(id) ? largestExpItem[id].id : id)
