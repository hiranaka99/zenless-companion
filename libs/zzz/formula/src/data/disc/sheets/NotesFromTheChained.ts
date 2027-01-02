import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import {
  allBoolConditionals,
  ownBuff,
  percent,
  registerDmgTypeBuff,
} from '../../util'
import { discBuffs, registerDisc } from '../util'

const key: DiscSetKey = 'NotesFromTheChained'

const { buff, gate, shown } = discBuffs(key)

const { triggersAbloom, triggersFreeze } = allBoolConditionals(key)

const anomaly_disorder_buff_ = gate(triggersFreeze.ifOn(percent(0.16)))

const sheet = registerDisc(
  key,
  buff(
    'set4_anomProf',
    ownBuff.combat.anomProf.add(gate(triggersAbloom.ifOn(48)))
  ),
  registerDmgTypeBuff(
    'set4_anomaly_disorder_buff_',
    ownBuff.combat.buff_,
    ['anomaly', 'disorder'],
    anomaly_disorder_buff_,
    { cond: shown }
  )
)
export default sheet
