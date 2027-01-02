import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { allBoolConditionals, ownBuff, percent } from '../../util'
import { discBuffs, registerDisc } from '../util'

const key: DiscSetKey = 'ThunderMetal'

const { buff, gate } = discBuffs(key)

const { enemy_shocked } = allBoolConditionals(key)

const sheet = registerDisc(
  key,
  buff(
    'set4_cond_enemy_shocked_atk_',
    ownBuff.combat.atk_.add(gate(enemy_shocked.ifOn(percent(0.28))))
  )
)
export default sheet
