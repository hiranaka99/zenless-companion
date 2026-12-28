import * as CinderCobalt from '@zenless-companion/zzz/formula/meta/wengine/CinderCobalt'
import dm from '@zenless-companion/zzz/stats/wengine/CinderCobalt'
import { cooldownField, durationField, fieldForBuff, st } from '../../util'
import { wengineSheet } from '../components'

const key = 'CinderCobalt'
const cond = CinderCobalt.conditionals
const buff = CinderCobalt.buffs

export default wengineSheet(key, [
  {
    type: 'conditional',
    conditional: {
      label: st('enterCombatOrSwitchIn'),
      metadata: cond.enteringCombatOrSwitchingIn,
      fields: [
        fieldForBuff(buff.enteringCombatOrSwitchingIn_atk_),
        durationField(dm.duration),
        cooldownField(dm.cd),
      ],
    },
  },
])
