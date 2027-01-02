import { cmpEq } from '@zenless-companion/pando/engine'
import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { allBoolConditionals, own, ownBuff, percent } from '../../util'
import { discBuffs, registerDisc } from '../util'

const key: DiscSetKey = 'DawnsBloom'

const { buff, gate } = discBuffs(key)

const { exSpecial_ult_used } = allBoolConditionals(key)

const sheet = registerDisc(
  key,
  buff(
    'set4_basic_dmg_',
    ownBuff.combat.dmg_.addWithDmgType('basic', gate(percent(0.2)))
  ),
  buff(
    'set4_extra_basic_dmg_',
    ownBuff.combat.dmg_.addWithDmgType(
      'basic',
      gate(
        cmpEq(
          own.char.specialty,
          'attack',
          exSpecial_ult_used.ifOn(percent(0.2))
        )
      )
    )
  )
)
export default sheet
