import type { BangbooKey } from '@zenless-companion/zzz/consts'
import * as BiggestFan from '@zenless-companion/zzz/formula/meta/bangboo/BiggestFan'
import { fieldForBuff } from '../../util'
import { bangbooSkill } from '../components'
import type { BangbooUISheet } from '../consts'

const key: BangbooKey = 'BiggestFan'
const buff = BiggestFan.buffs

const sheet: BangbooUISheet = {
  additionalAbility: bangbooSkill(key, 'additionalAbility', [
    { type: 'fields', fields: [fieldForBuff(buff.atk)] },
  ]),
}

export default sheet
