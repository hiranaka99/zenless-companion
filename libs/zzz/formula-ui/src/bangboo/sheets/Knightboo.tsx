import type { BangbooKey } from '@zenless-companion/zzz/consts'
import * as Knightboo from '@zenless-companion/zzz/formula/meta/bangboo/Knightboo'
import { fieldForBuff, trans } from '../../util'
import { bangbooSkill } from '../components'
import type { BangbooUISheet } from '../consts'

const key: BangbooKey = 'Knightboo'
const [, ch] = trans('bangboo', key)
const cond = Knightboo.conditionals
const buff = Knightboo.buffs

const sheet: BangbooUISheet = {
  additionalAbility: bangbooSkill(key, 'additionalAbility', [
    {
      type: 'conditional',
      conditional: {
        label: ch('knightsStar'),
        metadata: cond.knightsStar,
        fields: [fieldForBuff(buff.knightsStar_atk)],
      },
    },
  ]),
}

export default sheet
