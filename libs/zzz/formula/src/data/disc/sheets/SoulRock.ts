import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { allBoolConditionals, ownBuff } from '../../util'
import { discBuffs, registerDisc } from '../util'

const key: DiscSetKey = 'SoulRock'

const { buff, gate } = discBuffs(key)

const { hitLostHp } = allBoolConditionals(key)

const sheet = registerDisc(
  key,
  buff('dmg_red_', ownBuff.combat.dmg_red_.add(gate(hitLostHp.ifOn(0.4))))
)
export default sheet
