import * as HellfireGears from '@zenless-companion/zzz/formula/meta/wengine/HellfireGears'
import dm from '@zenless-companion/zzz/stats/wengine/HellfireGears'
import { durationField, fieldForBuff, trans } from '../../util'
import { wengineSheet } from '../components'

const key = 'HellfireGears'
const [, ch] = trans('wengine', key)
const cond = HellfireGears.conditionals
const buff = HellfireGears.buffs

export default wengineSheet(key, [
  {
    type: 'conditional',
    conditional: {
      label: ch('cond1'),
      metadata: cond.offField,
      fields: [fieldForBuff(buff.enerRegen)],
    },
  },
  {
    type: 'conditional',
    conditional: {
      label: ch('cond2'),
      metadata: cond.exSpecialUsed,
      fields: [fieldForBuff(buff.impact_), durationField(dm.duration)],
    },
  },
])
