import { prod } from '@zenless-companion/pando/engine'
import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { allNumConditionals, ownBuff, percent } from '../../util'
import { discBuffs, registerDisc } from '../util'

const key: DiscSetKey = 'ShadowHarmony'

const { buff, gate } = discBuffs(key)

const { stacks } = allNumConditionals(key, true, 0, 3)

const sheet = registerDisc(
  key,
  buff(
    'set4_stack_atk_',
    ownBuff.combat.atk_.add(gate(prod(stacks, percent(0.04))))
  ),
  buff(
    'set4_stack_crit_',
    ownBuff.combat.crit_.add(gate(prod(stacks, percent(0.04))))
  )
)
export default sheet
