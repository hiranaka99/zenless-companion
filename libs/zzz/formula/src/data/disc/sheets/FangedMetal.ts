import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { allBoolConditionals, ownBuff, percent } from '../../util'
import { discBuffs, registerDisc } from '../util'

const key: DiscSetKey = 'FangedMetal'

const { buff, gate } = discBuffs(key)

const { inflict_assault } = allBoolConditionals(key)

const sheet = registerDisc(
  key,
  buff(
    'set4_cond_inflict_assault',
    ownBuff.combat.common_dmg_.add(gate(inflict_assault.ifOn(percent(0.35))))
  )
)
export default sheet
