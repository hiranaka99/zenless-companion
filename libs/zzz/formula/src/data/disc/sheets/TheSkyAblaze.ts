import { cmpEq } from '@zenless-companion/pando/engine'
import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { allBoolConditionals, own, ownBuff, percent } from '../../util'
import { discBuffs, registerDisc } from '../util'

const key: DiscSetKey = 'TheSkyAblaze'

const { buff, gate } = discBuffs(key)

const { exSpecialUltUsed } = allBoolConditionals(key)

const sheet = registerDisc(
  key,
  buff(
    'set4_crit_dmg_',
    ownBuff.combat.crit_dmg_.add(
      gate(cmpEq(own.char.attribute, 'ether', percent(0.3)))
    )
  ),
  buff(
    'set4_atk_',
    ownBuff.combat.atk_.add(gate(exSpecialUltUsed.ifOn(percent(0.1))))
  )
)
export default sheet
