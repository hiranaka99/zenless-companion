import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { allBoolConditionals, ownBuff, percent } from '../../util'
import { discBuffs, registerDisc } from '../util'

const key: DiscSetKey = 'PufferElectro'

const { buff, gate } = discBuffs(key)

const { launching_ult } = allBoolConditionals(key)

const sheet = registerDisc(
  key,
  buff(
    'set4_dmg_',
    ownBuff.combat.dmg_.addWithDmgType('ult', gate(percent(0.2)))
  ),
  buff(
    'set4_cond_launching_ult_atk_',
    ownBuff.combat.atk_.add(gate(launching_ult.ifOn(percent(0.15))))
  )
)
export default sheet
