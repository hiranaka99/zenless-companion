import { cmpGE, prod, subscript, sum } from '@zenless-companion/pando/engine'
import type { WengineKey } from '@zenless-companion/zzz/consts'
import dm from '@zenless-companion/zzz/stats/wengine/YesterdayCalls'
import {
  allBoolConditionals,
  allNumConditionals,
  own,
  ownBuff,
  percent,
  teamBuff,
} from '../../util'
import { registerWengine, wengineBuffs } from '../util'

const key: WengineKey = 'YesterdayCalls'
const { phase } = own.wengine
const { buff, gate } = wengineBuffs(key)

const {
  offField,
  /** The CRIT DMG outlasts the stacks */
  stacksReached,
} = allBoolConditionals(key)
const { physExSpecialUsed } = allNumConditionals(key, true, 0, dm.stacks)

const sheet = registerWengine(
  key,

  buff(
    'cond_enerRegen',
    ownBuff.combat.enerRegen.add(
      gate(offField.ifOn(percent(subscript(phase, dm.enerRegen))))
    )
  ),
  buff(
    'cond_dazeInc_',
    ownBuff.combat.dazeInc_.add(
      gate(prod(physExSpecialUsed, percent(subscript(phase, dm.dazeInc_))))
    )
  ),
  buff(
    'cond_crit_dmg_',
    teamBuff.combat.crit_dmg_.addOnce(
      key,
      gate(
        cmpGE(
          sum(
            cmpGE(physExSpecialUsed, dm.stackThreshold, 1),
            stacksReached.ifOn(1)
          ),
          1,
          percent(subscript(phase, dm.crit_dmg_))
        )
      )
    )
  )
)
export default sheet
