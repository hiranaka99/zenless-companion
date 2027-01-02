import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { isStunned } from '../../common/enemy'
import { allBoolConditionals, ownBuff, percent } from '../../util'
import { discBuffs, registerDisc } from '../util'

const key: DiscSetKey = 'ShiningAria'

const { buff, gate } = discBuffs(key)

const { enemyHit } = allBoolConditionals(key)

const sheet = registerDisc(
  key,
  buff('set4_anomProf', ownBuff.combat.anomProf.add(gate(enemyHit.ifOn(36)))),
  buff(
    'set4_common_dmg_',
    ownBuff.combat.common_dmg_.add(gate(isStunned.ifOn(percent(0.25))))
  )
)
export default sheet
