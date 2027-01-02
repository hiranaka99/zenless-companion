import type { BangbooKey } from '@zenless-companion/zzz/consts'
import * as Snap from '@zenless-companion/zzz/formula/meta/bangboo/Snap'
import { fieldForBuff, trans } from '../../util'
import { bangbooSkill } from '../components'
import type { BangbooUISheet } from '../consts'

const key: BangbooKey = 'Snap'
const [, ch] = trans('bangboo', key)
const cond = Snap.conditionals
const buff = Snap.buffs

const sheet: BangbooUISheet = {
  activeSkill: bangbooSkill(key, 'activeSkill', [
    {
      type: 'conditional',
      conditional: {
        label: ch('superstar'),
        metadata: cond.superstar,
        fields: [fieldForBuff(buff.superstar_common_dmg_)],
      },
    },
  ]),
}

export default sheet
