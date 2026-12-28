import { subscript } from '@zenless-companion/pando/engine'
import type { WengineKey } from '@zenless-companion/zzz/consts'
import dm from '@zenless-companion/zzz/stats/wengine/LunarSemiluna'
import { allBoolConditionals, own, ownBuff, percent } from '../../util'
import { registerWengine, wengineBuffs } from '../util'

const key: WengineKey = 'LunarSemiluna'
const { phase } = own.wengine
const { buff, gate } = wengineBuffs(key)

const { exSpecialUsed } = allBoolConditionals(key)

const sheet = registerWengine(
  key,

  buff(
    'cond_basic_dmg_',
    ownBuff.combat.dmg_.addWithDmgType(
      'basic',
      gate(exSpecialUsed.ifOn(percent(subscript(phase, dm.basic_dmg_))))
    )
  )
)
export default sheet
