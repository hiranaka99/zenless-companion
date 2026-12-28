import * as CannonRotor from '@zenless-companion/zzz/formula/meta/wengine/CannonRotor'
import dm from '@zenless-companion/zzz/stats/wengine/CannonRotor'
import { cooldownField, fieldForBuff, trans } from '../../util'
import { PhaseWrapper, wengineSheet } from '../components'

const key = 'CannonRotor'
const [, ch] = trans('wengine', key)
const formula = CannonRotor.formulas
const buff = CannonRotor.buffs

export default wengineSheet(key, [
  {
    type: 'fields',
    fields: [fieldForBuff(buff.passive_atk_)],
  },
  {
    type: 'fields',
    fields: [
      {
        title: ch('damage'),
        fieldRef: formula.damage.tag,
      },
      cooldownField(
        <PhaseWrapper wKey={key}>{(phase) => dm.cooldown[phase]}</PhaseWrapper>
      ),
    ],
  },
])
