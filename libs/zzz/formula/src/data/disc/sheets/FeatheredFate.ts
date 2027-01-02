import { cmpEq } from '@zenless-companion/pando/engine'
import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { allBoolConditionals, own, ownBuff } from '../../util'
import { discBuffs, registerDisc } from '../util'

const key: DiscSetKey = 'FeatheredFate'

const { buff, gate } = discBuffs(key)

const { entersOrActive } = allBoolConditionals(key)

const sheet = registerDisc(
  key,
  buff(
    'set4_anomProf',
    ownBuff.combat.anomProf.add(gate(entersOrActive.ifOn(50)))
  ),
  buff(
    'set4_buff_',
    ownBuff.combat.buff_.addWithDmgType(
      'anomaly',
      gate(entersOrActive.ifOn(cmpEq(own.char.attribute, 'lumiflux', 0.15)))
    )
  )
)
export default sheet
