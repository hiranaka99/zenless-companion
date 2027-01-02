import { prod } from '@zenless-companion/pando/engine'
import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { allNumConditionals, ownBuff, percent } from '../../util'
import { discBuffs, registerDisc } from '../util'

const key: DiscSetKey = 'WoodpeckerElectro'

const { buff, gate } = discBuffs(key)

const { crit_basic_dodge_ex } = allNumConditionals(key, true, 0, 3)

const sheet = registerDisc(
  key,
  buff(
    'set4_cond_crit_basic_dodge_ex_atk_',
    ownBuff.combat.atk_.add(gate(prod(percent(0.09), crit_basic_dodge_ex)))
  )
)
export default sheet
