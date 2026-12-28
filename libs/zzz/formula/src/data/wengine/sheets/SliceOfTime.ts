import type { WengineKey } from '@zenless-companion/zzz/consts'

import { registerWengine } from '../util'

const key: WengineKey = 'SliceOfTime'

const sheet = registerWengine(
  key

  // TODO: decibal
  // TODO: energy
)
export default sheet
