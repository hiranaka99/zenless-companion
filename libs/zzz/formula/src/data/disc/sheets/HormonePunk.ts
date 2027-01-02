import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { allBoolConditionals, ownBuff, percent } from '../../util'
import { discBuffs, registerDisc } from '../util'

const key: DiscSetKey = 'HormonePunk'

const { buff, gate } = discBuffs(key)

const { entering_combat } = allBoolConditionals(key)

const sheet = registerDisc(
  key,
  buff(
    'set4_cond_entering_combat',
    ownBuff.combat.atk_.add(gate(entering_combat.ifOn(percent(0.25))))
  )
)
export default sheet
