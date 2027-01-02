import { cmpEq, prod } from '@zenless-companion/pando/engine'
import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import {
  allBoolConditionals,
  allNumConditionals,
  own,
  ownBuff,
} from '../../util'
import { discBuffs, registerDisc } from '../util'

const key: DiscSetKey = 'WutheringSalon'

const { buff, gate } = discBuffs(key)

const { windsweptTriggered } = allBoolConditionals(key)
const { exSpecialUsed } = allNumConditionals(key, true, 0, 2)

const sheet = registerDisc(
  key,
  buff(
    'set4_anomProf',
    ownBuff.combat.anomProf.add(gate(prod(exSpecialUsed, 25)))
  ),
  buff(
    'set4_common_dmg_',
    ownBuff.combat.common_dmg_.add(
      gate(cmpEq(own.char.attribute, 'wind', windsweptTriggered.ifOn(0.18)))
    )
  )
)
export default sheet
