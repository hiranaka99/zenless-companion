import { cmpGE } from '@zenless-companion/pando/engine'
import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { own, ownBuff, percent } from '../../util'
import { discBuffs, registerDisc } from '../util'

const key: DiscSetKey = 'ThornedRose'

const { buff, gate } = discBuffs(key)

const sheet = registerDisc(
  key,
  buff('set4_dmg_', ownBuff.combat.common_dmg_.add(gate(percent(0.15)))),
  buff(
    'set4_crit_',
    ownBuff.combat.crit_.add(
      gate(
        cmpGE(
          own.initial.def,
          1800,
          percent(0.16),
          cmpGE(own.initial.def, 1000, percent(0.08))
        )
      )
    )
  )
)
export default sheet
