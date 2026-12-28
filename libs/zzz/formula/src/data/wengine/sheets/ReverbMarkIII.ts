import { subscript } from '@zenless-companion/pando/engine'
import type { WengineKey } from '@zenless-companion/zzz/consts'
import dm from '@zenless-companion/zzz/stats/wengine/ReverbMarkIII'
import { allBoolConditionals, own, teamBuff } from '../../util'
import { registerWengine, wengineBuffs } from '../util'

const key: WengineKey = 'ReverbMarkIII'
const { phase } = own.wengine
const { buff, gate } = wengineBuffs(key)

const { chainOrUltUsed } = allBoolConditionals(key)

const sheet = registerWengine(
  key,

  buff(
    'atk_',
    teamBuff.combat.atk_.addOnce(
      key,
      gate(chainOrUltUsed.ifOn(subscript(phase, dm.atk_)))
    )
  )
)
export default sheet
