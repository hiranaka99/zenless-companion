import { subscript } from '@zenless-companion/pando/engine'
import type { WengineKey } from '@zenless-companion/zzz/consts'
import dm from '@zenless-companion/zzz/stats/wengine/VortexArrow'
import { own, ownBuff } from '../../util'
import { registerWengine, wengineBuffs } from '../util'

const key: WengineKey = 'VortexArrow'
const { phase } = own.wengine
const { buff, gate } = wengineBuffs(key)

const sheet = registerWengine(
  key,

  buff(
    'passive_daze_',
    ownBuff.combat.dazeInc_.add(gate(subscript(phase, dm.daze_)))
  )
)
export default sheet
