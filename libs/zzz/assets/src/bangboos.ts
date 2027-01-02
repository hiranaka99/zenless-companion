import type { BangbooKey } from '@zenless-companion/zzz/consts'
import otherBangboos from './common/bangboo'
import icons from './gen/bangboos/icon'

export function bangbooAsset(key: BangbooKey): string {
  return icons[key]
}

/** The picture of a Bangboo without a key, by its game ID. */
export function otherBangbooIcon(id: string) {
  return otherBangboos[id]
}
