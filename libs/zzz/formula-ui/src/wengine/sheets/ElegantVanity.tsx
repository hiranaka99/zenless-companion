import * as ElegantVanity from '@zenless-companion/zzz/formula/meta/wengine/ElegantVanity'
import dm from '@zenless-companion/zzz/stats/wengine/ElegantVanity'
import { durationField, fieldForBuff, trans } from '../../util'
import { wengineSheet } from '../components'

const key = 'ElegantVanity'
const [, ch] = trans('wengine', key)
const cond = ElegantVanity.conditionals
const buff = ElegantVanity.buffs

export default wengineSheet(key, [
  {
    type: 'conditional',
    conditional: {
      label: ch('cond'),
      metadata: cond.consumed25Energy,
      fields: [fieldForBuff(buff.common_dmg_), durationField(dm.buffDuration)],
    },
  },
])
