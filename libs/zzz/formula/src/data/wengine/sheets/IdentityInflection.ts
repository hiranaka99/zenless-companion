import type { WengineKey } from '@zenless-companion/zzz/consts'
import { registerWengine } from '../util'

const key: WengineKey = 'IdentityInflection'

const sheet = registerWengine(key)
export default sheet
