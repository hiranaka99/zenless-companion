import { subscript } from '@zenless-companion/pando/engine'
import type { WengineKey } from '@zenless-companion/zzz/consts'
import dm from '@zenless-companion/zzz/stats/wengine/VortexHatchet'
import { allBoolConditionals, own, ownBuff } from '../../util'
import { registerWengine, wengineBuffs } from '../util'

const key: WengineKey = 'VortexHatchet'
const { phase } = own.wengine
const { buff, gate } = wengineBuffs(key)

const { entering } = allBoolConditionals(key)

const sheet = registerWengine(
  key,

  buff(
    'cond_impact_',
    ownBuff.combat.impact_.add(
      gate(entering.ifOn(subscript(phase, dm.impact_)))
    )
  )
)
export default sheet
