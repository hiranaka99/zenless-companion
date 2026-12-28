import { prod, subscript } from '@zenless-companion/pando/engine'
import type { WengineKey } from '@zenless-companion/zzz/consts'
import dm from '@zenless-companion/zzz/stats/wengine/TheBrimstone'
import { allNumConditionals, own, ownBuff } from '../../util'
import { registerWengine, wengineBuffs } from '../util'

const key: WengineKey = 'TheBrimstone'
const { phase } = own.wengine
const { buff, gate } = wengineBuffs(key)

const { hit_basic_dash_dodge } = allNumConditionals(key, true, 0, dm.stack)

const sheet = registerWengine(
  key,

  buff(
    'cond_atk_',
    ownBuff.combat.atk_.add(
      gate(prod(hit_basic_dash_dodge, subscript(phase, dm.atk_)))
    )
  )
)
export default sheet
