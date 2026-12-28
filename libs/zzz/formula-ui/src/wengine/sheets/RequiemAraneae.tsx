import * as RequiemAraneae from '@zenless-companion/zzz/formula/meta/wengine/RequiemAraneae'
import dm from '@zenless-companion/zzz/stats/wengine/RequiemAraneae'
import { durationField, fieldForBuff, trans } from '../../util'
import { wengineSheet } from '../components'

const key = 'RequiemAraneae'
const [, ch] = trans('wengine', key)
const cond = RequiemAraneae.conditionals
const buff = RequiemAraneae.buffs

export default wengineSheet(key, [
  {
    type: 'conditional',
    conditional: {
      label: ch('cond_electricExSpecialUsed'),
      metadata: cond.electricExSpecialUsed,
      fields: [
        fieldForBuff(buff.cond_anomProf),
        fieldForBuff(buff.cond_common_dmg_),
        fieldForBuff(buff.cond_disorder_dmg_),
        durationField(dm.duration),
      ],
    },
  },
])
