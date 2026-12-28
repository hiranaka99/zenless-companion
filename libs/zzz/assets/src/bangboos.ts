import type { BangbooKey } from '@zenless-companion/zzz/consts'
import bangboos from './gen/bangboos'

export function bangbooAsset(key: BangbooKey, asset: 'icon'): string {
  return bangboos[key][asset]
}
