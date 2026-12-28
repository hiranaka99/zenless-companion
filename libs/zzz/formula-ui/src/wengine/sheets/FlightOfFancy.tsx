import * as FlightOfFancy from '@zenless-companion/zzz/formula/meta/wengine/FlightOfFancy'
import dm from '@zenless-companion/zzz/stats/wengine/FlightOfFancy'
import { cooldownField, durationField, fieldForBuff, trans } from '../../util'
import { wengineSheet } from '../components'

const key = 'FlightOfFancy'
const [, ch] = trans('wengine', key)
const cond = FlightOfFancy.conditionals
const buff = FlightOfFancy.buffs

export default wengineSheet(key, [
  {
    type: 'fields',
    fields: [fieldForBuff(buff.anomBuildup_)],
  },
  {
    type: 'conditional',
    conditional: {
      label: ch('cond'),
      metadata: cond.etherDmg,
      fields: [
        fieldForBuff(buff.etherDmg_anomProf),
        durationField(dm.duration),
        cooldownField(dm.cd),
      ],
    },
  },
])
