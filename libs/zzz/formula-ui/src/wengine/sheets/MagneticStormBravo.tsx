import * as MagneticStormBravo from '@zenless-companion/zzz/formula/meta/wengine/MagneticStormBravo'
import dm from '@zenless-companion/zzz/stats/wengine/MagneticStormBravo'
import { cooldownField, durationField, fieldForBuff, trans } from '../../util'
import { wengineSheet } from '../components'

const key = 'MagneticStormBravo'
const [, ch] = trans('wengine', key)
const cond = MagneticStormBravo.conditionals
const buff = MagneticStormBravo.buffs

export default wengineSheet(key, [
  {
    type: 'conditional',
    conditional: {
      label: ch('cond'),
      metadata: cond.anomalyBuildupIncreased,
      fields: [
        fieldForBuff(buff.anomProf),
        durationField(dm.duration),
        cooldownField(dm.cooldown),
      ],
    },
  },
])
