import { cmpGE } from '@zenless-companion/pando/engine'
import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { allBoolConditionals, own, ownBuff, percent } from '../../util'
import { discBuffs, registerDisc } from '../util'

const key: DiscSetKey = 'BranchBladeSong'

const { buff, gate } = discBuffs(key)

const { apply_or_trigger } = allBoolConditionals(key)

const sheet = registerDisc(
  key,
  buff(
    'set4_passive',
    ownBuff.combat.crit_dmg_.add(
      gate(cmpGE(own.final.anomMas, 115, percent(0.3)))
    )
  ),
  buff(
    'set4_cond',
    ownBuff.combat.crit_.add(gate(apply_or_trigger.ifOn(percent(0.12))))
  )
)
export default sheet
