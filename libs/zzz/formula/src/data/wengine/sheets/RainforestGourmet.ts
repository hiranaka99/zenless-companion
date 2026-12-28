import { prod, subscript } from '@zenless-companion/pando/engine'
import type { WengineKey } from '@zenless-companion/zzz/consts'
import dm from '@zenless-companion/zzz/stats/wengine/RainforestGourmet'
import { allNumConditionals, own, ownBuff } from '../../util'
import { registerWengine, wengineBuffs } from '../util'

const key: WengineKey = 'RainforestGourmet'
const { phase } = own.wengine
const { buff, gate } = wengineBuffs(key)

const { energyConsumed } = allNumConditionals(key, true, 0, dm.stacks)

const sheet = registerWengine(
  key,

  buff(
    'atk_',
    ownBuff.combat.atk_.add(
      gate(prod(energyConsumed, subscript(phase, dm.atk_)))
    )
  )
)
export default sheet
