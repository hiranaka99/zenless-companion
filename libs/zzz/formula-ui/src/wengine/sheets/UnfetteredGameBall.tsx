import * as UnfetteredGameBall from '@zenless-companion/zzz/formula/meta/wengine/UnfetteredGameBall'
import dm from '@zenless-companion/zzz/stats/wengine/UnfetteredGameBall'
import { durationField, fieldForBuff, trans } from '../../util'
import { wengineSheet } from '../components'

const key = 'UnfetteredGameBall'
const [, ch] = trans('wengine', key)
const cond = UnfetteredGameBall.conditionals
const buff = UnfetteredGameBall.buffs

export default wengineSheet(key, [
  {
    type: 'conditional',
    conditional: {
      label: ch('cond'),
      metadata: cond.anomaly_counter,
      fields: [fieldForBuff(buff.cond_crit_), durationField(dm.duration)],
    },
  },
])
