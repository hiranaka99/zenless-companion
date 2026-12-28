import * as FusionCompiler from '@zenless-companion/zzz/formula/meta/wengine/FusionCompiler'
import dm from '@zenless-companion/zzz/stats/wengine/FusionCompiler'
import { durationField, fieldForBuff, trans } from '../../util'
import { wengineSheet } from '../components'

const key = 'FusionCompiler'
const [, ch] = trans('wengine', key)
const cond = FusionCompiler.conditionals
const buff = FusionCompiler.buffs

export default wengineSheet(key, [
  {
    type: 'fields',
    fields: [fieldForBuff(buff.passive_atk_)],
  },
  {
    type: 'conditional',
    conditional: {
      label: ch('cond'),
      metadata: cond.specialUsed,
      fields: [fieldForBuff(buff.anomProf), durationField(dm.duration)],
    },
  },
])
