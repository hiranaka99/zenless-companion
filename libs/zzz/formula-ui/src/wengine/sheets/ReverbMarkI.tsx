import * as ReverbMarkI from '@zenless-companion/zzz/formula/meta/wengine/ReverbMarkI'
import dm from '@zenless-companion/zzz/stats/wengine/ReverbMarkI'
import { durationField, fieldForBuff, trans } from '../../util'
import { wengineSheet } from '../components'

const key = 'ReverbMarkI'
const [, ch] = trans('wengine', key)
const cond = ReverbMarkI.conditionals
const buff = ReverbMarkI.buffs

export default wengineSheet(key, [
  {
    type: 'conditional',
    conditional: {
      label: ch('cond'),
      metadata: cond.exSpecialUsed,
      fields: [fieldForBuff(buff.impact_), durationField(dm.duration)],
    },
  },
])
