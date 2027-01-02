import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { allBoolConditionals, ownBuff, percent } from '../../util'
import { discBuffs, registerDisc } from '../util'

const key: DiscSetKey = 'PhaethonsMelody'

const { buff, gate } = discBuffs(key)

const { squad_use_ex, not_char_use_ex } = allBoolConditionals(key)

const sheet = registerDisc(
  key,
  buff(
    'set4_squad_anomProf',
    ownBuff.combat.anomProf.add(gate(squad_use_ex.ifOn(45)))
  ),
  buff(
    'set4_not_self_ether_',
    ownBuff.combat.dmg_.ether.add(
      gate(squad_use_ex.ifOn(not_char_use_ex.ifOn(percent(0.25))))
    )
  )
)
export default sheet
