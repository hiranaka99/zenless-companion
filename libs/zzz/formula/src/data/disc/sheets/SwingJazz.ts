import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { allBoolConditionals, percent, teamBuff } from '../../util'
import { discBuffs, registerDisc } from '../util'

const key: DiscSetKey = 'SwingJazz'

const { buff, gate } = discBuffs(key)

const { chain_or_ult } = allBoolConditionals(key)

const sheet = registerDisc(
  key,
  buff(
    'set4_cond_chain_or_ult',
    teamBuff.combat.common_dmg_.addOnce(
      key,
      gate(chain_or_ult.ifOn(percent(0.15)))
    )
  )
)
export default sheet
