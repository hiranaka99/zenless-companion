import { prod, subscript } from '@zenless-companion/pando/engine'
import type { WengineKey } from '@zenless-companion/zzz/consts'
import dm from '@zenless-companion/zzz/stats/wengine/FlightOfFancy'
import { allNumConditionals, own, ownBuff } from '../../util'
import { registerWengine, wengineBuffs } from '../util'

const key: WengineKey = 'FlightOfFancy'
const { phase } = own.wengine
const { buff, gate } = wengineBuffs(key)

const { etherDmg } = allNumConditionals(key, true, 0, dm.stacks)

const sheet = registerWengine(
  key,
  buff(
    'anomBuildup_',
    ownBuff.combat.anomBuildup_.add(gate(subscript(phase, dm.anomBuildup_)))
  ),

  buff(
    'etherDmg_anomProf',
    ownBuff.combat.anomProf.add(
      gate(prod(etherDmg, subscript(phase, dm.anomProf)))
    )
  )
)
export default sheet
