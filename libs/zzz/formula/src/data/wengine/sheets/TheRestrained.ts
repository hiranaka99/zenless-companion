import { prod, subscript } from '@zenless-companion/pando/engine'
import type { WengineKey } from '@zenless-companion/zzz/consts'
import dm from '@zenless-companion/zzz/stats/wengine/TheRestrained'
import { allNumConditionals, own, ownBuff } from '../../util'
import { registerWengine, wengineBuffs } from '../util'

const key: WengineKey = 'TheRestrained'
const { phase } = own.wengine
const { buff, gate } = wengineBuffs(key)

const { dmg_daze_ } = allNumConditionals(key, true, 0, dm.stacks)

const sheet = registerWengine(
  key,

  buff(
    'basic_dmg_',
    ownBuff.combat.dmg_.addWithDmgType(
      'basic',
      gate(prod(dmg_daze_, subscript(phase, dm.dmg_daze_)))
    )
  ),
  buff(
    'basic_daze_',
    ownBuff.combat.dazeInc_.addWithDmgType(
      'basic',
      gate(prod(dmg_daze_, subscript(phase, dm.dmg_daze_)))
    )
  )
)
export default sheet
