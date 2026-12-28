import type { BangbooKey } from '@zenless-companion/zzz/consts'
import { Translate } from '@zenless-companion/zzz/i18n/translate'

export function BangbooName({ bangbooKey }: { bangbooKey: BangbooKey }) {
  return <Translate ns="bangbooNames_gen" key18={bangbooKey} />
}
