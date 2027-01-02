import { prod } from '@zenless-companion/pando/engine'
import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { allNumConditionals, ownBuff, percent } from '../../util'
import { discBuffs, registerDisc } from '../util'

const key: DiscSetKey = 'ChaoticMetal'

const { buff, gate } = discBuffs(key)

const { trigger_corruption } = allNumConditionals(key, true, 0, 6)
const sheet = registerDisc(
  key,
  buff('set4_passive', ownBuff.combat.crit_dmg_.add(gate(percent(0.2)))),
  buff(
    'set4_cond_trigger_corruption',
    ownBuff.combat.crit_dmg_.add(gate(prod(trigger_corruption, percent(0.055))))
  )
)
export default sheet
