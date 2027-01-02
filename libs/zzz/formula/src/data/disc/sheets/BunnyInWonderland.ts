import { cmpEq, prod } from '@zenless-companion/pando/engine'
import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { allNumConditionals, own, percent, teamBuff } from '../../util'
import { discBuffs, registerDisc } from '../util'

const key: DiscSetKey = 'BunnyInWonderland'

const { buff, gate } = discBuffs(key)

const { exSpecial_assist } = allNumConditionals(key, true, 0, 3)

const sheet = registerDisc(
  key,
  buff(
    'set4_dmg_',
    teamBuff.combat.common_dmg_.addOnce(
      key,
      gate(
        cmpEq(
          own.char.specialty,
          'defense',
          prod(exSpecial_assist, percent(0.06))
        )
      )
    )
  )
)
export default sheet
