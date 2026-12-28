import * as IdentityBase from '@zenless-companion/zzz/formula/meta/wengine/IdentityBase'
import dm from '@zenless-companion/zzz/stats/wengine/IdentityBase'
import { durationField, fieldForBuff, trans } from '../../util'
import { wengineSheet } from '../components'

const key = 'IdentityBase'
const [, ch] = trans('wengine', key)
const cond = IdentityBase.conditionals
const buff = IdentityBase.buffs

export default wengineSheet(key, [
  {
    type: 'conditional',
    conditional: {
      label: ch('cond'),
      metadata: cond.equipperAttacked,
      fields: [fieldForBuff(buff.def_), durationField(dm.duration)],
    },
  },
])
