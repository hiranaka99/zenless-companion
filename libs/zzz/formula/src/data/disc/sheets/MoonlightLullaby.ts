import { cmpEq } from '@zenless-companion/pando/engine'
import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { allBoolConditionals, own, percent, teamBuff } from '../../util'
import { discBuffs, registerDisc } from '../util'

const key: DiscSetKey = 'MoonlightLullaby'

const { buff, gate } = discBuffs(key)

const { exSpecial_ult_used } = allBoolConditionals(key)

const sheet = registerDisc(
  key,
  buff(
    'set4_common_dmg_',
    teamBuff.combat.common_dmg_.addOnce(
      key,
      gate(
        cmpEq(
          own.char.specialty,
          'support',
          exSpecial_ult_used.ifOn(percent(0.18))
        )
      )
    )
  )
)
export default sheet
