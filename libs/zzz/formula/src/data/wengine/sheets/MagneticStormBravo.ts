import { subscript } from '@zenless-companion/pando/engine'
import type { WengineKey } from '@zenless-companion/zzz/consts'
import dm from '@zenless-companion/zzz/stats/wengine/MagneticStormBravo'
import { allBoolConditionals, own, ownBuff } from '../../util'
import { registerWengine, wengineBuffs } from '../util'

const key: WengineKey = 'MagneticStormBravo'
const { phase } = own.wengine
const { buff, gate } = wengineBuffs(key)

const { anomalyBuildupIncreased } = allBoolConditionals(key)

const sheet = registerWengine(
  key,

  buff(
    'anomProf',
    ownBuff.combat.anomProf.add(
      gate(anomalyBuildupIncreased.ifOn(subscript(phase, dm.anomProf)))
    )
  )
)
export default sheet
