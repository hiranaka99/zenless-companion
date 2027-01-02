import type { BangbooKey } from '@zenless-companion/zzz/consts'
import * as Sleepwalkerboo from '@zenless-companion/zzz/formula/meta/bangboo/Sleepwalkerboo'
import { fieldForBuff } from '../../util'
import { bangbooSkill } from '../components'
import type { BangbooUISheet } from '../consts'

const key: BangbooKey = 'Sleepwalkerboo'
const buff = Sleepwalkerboo.buffs

const sheet: BangbooUISheet = {
  additionalAbility: bangbooSkill(key, 'additionalAbility', [
    { type: 'fields', fields: [fieldForBuff(buff.indep_dmg_)] },
  ]),
}

export default sheet
