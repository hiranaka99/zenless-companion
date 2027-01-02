import type { BangbooKey } from '@zenless-companion/zzz/consts'
import otherBangboos from './common/bangboo'
import bangboos from './gen/bangboos'

export function bangbooAsset(key: BangbooKey): string {
  return bangboos[key].icon
}

/** The picture of a Bangboo without a key, by its game ID. */
export function otherBangbooIcon(id: string) {
  return otherBangboos[id]
}
