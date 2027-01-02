import type { WengineKey } from '@zenless-companion/zzz/consts'

import { registerWengine } from '../util'

const key: WengineKey = 'SliceOfTime'

// Its Decibels and Energy are not modeled.
const sheet = registerWengine(key)
export default sheet
