import { cmpGE, prod, subscript } from '@zenless-companion/pando/engine'
import type { WengineKey } from '@zenless-companion/zzz/consts'
import dm from '@zenless-companion/zzz/stats/wengine/Thoughtbop'
import {
  allBoolConditionals,
  allNumConditionals,
  own,
  ownBuff,
  percent,
  teamBuff,
} from '../../util'
import { registerWengine, wengineBuffs } from '../util'

const key: WengineKey = 'Thoughtbop'
const { phase } = own.wengine
const { buff, gate } = wengineBuffs(key)

const { offField } = allBoolConditionals(key)
const { physExSpecialUsed } = allNumConditionals(key, true, 0, dm.maxStacks)

const sheet = registerWengine(
  key,

  buff(
    'cond_enerRegen',
    ownBuff.combat.enerRegen.add(
      gate(offField.ifOn(percent(subscript(phase, dm.enerRegen))))
    )
  ),
  buff(
    'team_common_dmg_',
    teamBuff.combat.common_dmg_.addOnce(
      key,
      gate(prod(physExSpecialUsed, percent(subscript(phase, dm.common_dmg_))))
    )
  ),
  buff(
    'team_atk_',
    teamBuff.combat.atk_.addOnce(
      key,
      gate(
        cmpGE(physExSpecialUsed, dm.stackThreshold, subscript(phase, dm.atk_))
      )
    )
  )
)
export default sheet
