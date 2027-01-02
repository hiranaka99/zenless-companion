import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { allBoolConditionals, ownBuff, percent } from '../../util'
import { discBuffs, registerDisc } from '../util'

const key: DiscSetKey = 'InfernoMetal'

const { buff, gate } = discBuffs(key)

const { hitting_burning_enemy } = allBoolConditionals(key)

const sheet = registerDisc(
  key,
  buff(
    'set4_cond_hitting_burning_enemy',
    ownBuff.combat.crit_.add(gate(hitting_burning_enemy.ifOn(percent(0.28))))
  )
)
export default sheet
